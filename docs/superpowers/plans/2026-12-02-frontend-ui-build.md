# Frontend UI Build Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây toàn bộ giao diện web/PWA cho các chức năng backend đã có (65 route `/api/v1` + các route bổ sung trong plan backend), theo hành trình discover → evaluate → join → play → rate, với chất lượng thiết kế được kiểm soát bằng hai skill **impeccable** và **taste**.

**Architecture:** Next.js 16 App Router đóng vai trò BFF: trình duyệt không bao giờ giữ token API; token nằm trong cookie `httpOnly` mã hóa bằng iron-session và chỉ server Next gọi API Go. Đọc dữ liệu bằng Server Component, ghi bằng Server Action kèm `Idempotency-Key`; TanStack Query chỉ dùng cho ba chỗ cần polling/cuộn vô hạn. Type TypeScript sinh từ `docs/api/openapi.json`, không viết tay.

**Tech Stack:** Next.js 16.x (bản vá mới nhất), React 19.2, TypeScript strict, Tailwind CSS 4, shadcn/ui, iron-session 8, openapi-typescript + openapi-fetch, TanStack Query 5, Vitest, Playwright + `@axe-core/playwright`.

**Spec:** [PRD](../../PRD.md) (E01–E14, sitemap §9), [PRODUCT_BLUEPRINT](../../PRODUCT_BLUEPRINT.md), [GL-03 journeys và DECISIONS](../../specs/), [ARCHITECTURE_DECISIONS](../../ARCHITECTURE_DECISIONS.md) ADR-009, hợp đồng `docs/api/openapi.json` (sản phẩm của Task 11 trong [plan backend](2026-12-02-backend-pilot-hardening.md)). Thiết kế UX từng luồng do `/impeccable shape` tạo ra ở đầu mỗi slice, thay cho một spec brainstorming chung.

## Global Constraints

- Thư mục làm việc của mọi lệnh npm: `src/web`. Node **22 LTS** (CI đã dùng 22; taste-skill 2.5.x yêu cầu ≥22; máy local đang là 20.20.1).
- Copy giao diện bằng tiếng Việt; identifier, tên route, tên file bằng tiếng Anh.
- Trình duyệt không gọi API Go trực tiếp và không thấy token. Biến môi trường `API_BASE_URL` chỉ đọc ở server (bỏ `NEXT_PUBLIC_API_BASE_URL`).
- Không hiển thị trạng thái "đã tham gia", "đã thanh toán", "đã hủy" trước khi server xác nhận (ADR-009). Không optimistic update cho các lệnh này.
- Mọi lệnh mà OpenAPI khai báo header `Idempotency-Key` phải gửi key sinh ở client và **dùng lại đúng key đó khi thử lại**.
- Giờ kèo hiển thị theo `venue.timeZone` của kèo, không theo múi giờ trình duyệt. Tiền hiển thị từ `feeMinor`/`depositMinor` + `currency`.
- Mặc định Server Component; chỉ thêm `'use client'` khi cần state, effect hoặc API trình duyệt.
- Một họ icon duy nhất: `lucide-react` (đi kèm shadcn). Không emoji trong UI.
- Font phải có đủ glyph tiếng Việt, nạp bằng `next/font` với `subsets: ['vietnamese']`.
- Chỉ giao diện sáng cho pilot; token đặt tên theo ngữ nghĩa để thêm giao diện tối sau.
- WCAG 2.2 AA; mobile-first từ 360px; không cuộn ngang ở 360px.
- Next.js 16: file chặn request là `proxy.ts` (không phải `middleware.ts`). Thư mục `node_modules/next/dist/docs/` không tồn tại ở bản đã cài; tra context7 `/vercel/next.js`.
- Pilot chạy **một** instance web (cơ chế chống refresh trùng nằm trong bộ nhớ process). Next phải đứng sau reverse proxy ghi đè `X-Forwarded-For`.
- API Go phải chạy với `TRUSTED_PROXY_CIDRS` chứa địa chỉ của server Next (ADR-019). Thiếu biến này, mọi người dùng đi qua BFF dùng chung một nhóm giới hạn tần suất: đăng ký dừng cho tất cả sau 10 lần/giờ, quên mật khẩu sau 30 lần/giờ.
- Khi chạy E2E (local và CI): API chạy với `TRUSTED_PROXY_CIDRS=127.0.0.0/8`; mỗi worker Playwright gửi một `X-Forwarded-For` riêng (`extraHTTPHeaders`) và dùng email duy nhất cho mỗi lần chạy (quên mật khẩu cách nhau 60 giây cho mỗi cặp email + nguồn, tối đa 5 lần/24 giờ cho mỗi email).
- Mã lỗi backend cần xử lý riêng ở mọi trang chi tiết: id sai định dạng trả 400 `validation_failed` → trang gọi `notFound()` như với 404.
- Baseline trước mỗi commit: `npm run lint && npm run typecheck && npm run test && npm run build`.
- Không thêm tính năng ngoài MVP (Club, Coach, Tournament, feed, ví, gamification).

## Vai trò của hai skill

> **Cập nhật 2026-12-03 — không dùng taste-skill.** Khi cài, bản quét bảo mật của `skills` CLI xếp `design-taste-frontend` 2.5.1 ở mức **CRITICAL** (Gen Agent Trust Hub: domain trong danh sách đen, nguy cơ prompt injection khi đọc trang web bất kỳ); gói nặng 38 MB, 1.631 file kèm script chạy được. Skill đã được gỡ và không commit. **impeccable đảm nhận cả landing `/`**: F0 Step 3 bỏ qua; F1 Step 3 dựng landing bằng `/impeccable shape` → build → `/impeccable critique` + `polish`, giữ nguyên ý đồ "chuyển động vừa phải, mật độ thấp, hợp điện thoại tầm trung". Bảng và các đoạn về taste-skill bên dưới giữ lại làm lịch sử quyết định.

| | taste-skill (`design-taste-frontend`) | impeccable |
| --- | --- | --- |
| Dùng cho | Trang landing `/` và đề xuất hướng thị giác ban đầu (bảng màu, cặp font, mức chuyển động) | Toàn bộ màn hình sản phẩm: auth, tìm kèo, tham gia, thanh toán, phòng chat, admin |
| Lý do | Tài liệu của skill ghi rõ phạm vi là landing/portfolio/redesign, **không** dành cho dashboard hay UI nhiều bước | Có lệnh cho cả vòng đời: `shape`, `critique`, `harden`, `adapt`, `clarify`, `onboard`, `polish`, `audit`, `extract`, và bộ dò tĩnh `npx impeccable detect` |
| Đầu ra | Landing hoàn chỉnh + giá trị token đề xuất | `PRODUCT.md`, `DESIGN.md`, brief trong `.impeccable/`, báo cáo critique/audit |

**Quy tắc khi hai skill mâu thuẫn:** `DESIGN.md` là nguồn sự thật duy nhất về token. taste-skill chạy trước một lần để đề xuất hướng; `/impeccable document` ghi hướng đó vào `DESIGN.md`; từ đó taste-skill chỉ làm việc trên `/` và phải dùng token trong `DESIGN.md`. Cổng chất lượng của mọi màn hình, kể cả landing, là `npx impeccable detect` và `/impeccable audit`.

**Thiết lập taste cho landing:** `DESIGN_VARIANCE=6`, `MOTION_INTENSITY=4`, `VISUAL_DENSITY=4` (thấp hơn mặc định 8/6/4 vì người dùng chủ yếu dùng điện thoại Android tầm trung ngoài sân). Bản 2.5.x có thể đổi tên tham số; khi đó giữ nguyên ý đồ này và dùng loại trang `software`.

## Vòng thiết kế cho mỗi slice (gọi tắt: **Design Loop**)

Mỗi slice từ F3 trở đi chạy đúng trình tự này cho từng route của slice:

1. `/impeccable shape <tên luồng>` — chốt brief UX (mục tiêu, trạng thái, nội dung) **trước khi viết code**.
2. Viết test Playwright của slice (đang fail), rồi dựng màn hình bằng Server Component + shadcn + token.
3. `/impeccable critique <route>` — sửa hết vấn đề P0/P1.
4. `/impeccable harden <route>` — lỗi, loading, rỗng, chuỗi tiếng Việt dài, mất mạng.
5. `/impeccable adapt <route>` — 360px, 768px, 1280px.
6. `/impeccable clarify <route>` — copy tiếng Việt. `/impeccable onboard <route>` nếu route có trạng thái rỗng/lần đầu.
7. `/impeccable polish <route>`.
8. **Cổng:** `npx impeccable detect app/<đường dẫn slice>` không còn phát hiện; `/impeccable audit <route>` không còn P0/P1; baseline xanh; spec Playwright của slice xanh.

Sau F5 và sau F8 chạy `/impeccable extract` để đưa pattern lặp lại vào `components/` và cập nhật `DESIGN.md`.

## Cấu trúc file

```text
src/web/
  proxy.ts                      làm mới phiên + chặn route cần đăng nhập
  app/
    (marketing)/page.tsx        landing (taste-skill)
    (auth)/…                    register, login, verify-email, forgot-password, reset-password
    (app)/layout.tsx            khung ứng dụng: thanh điều hướng dưới (mobile) / trên (desktop)
    (app)/…                     onboarding, matches, venues, activity, notifications, payments, refunds, profile, players, settings
    (admin)/admin/…             organizers, moderation, venues, accounts, metrics
    api/bff/…                   route handler GET cho polling/cuộn vô hạn
  lib/api/schema.d.ts           sinh từ OpenAPI (không sửa tay)
  lib/api/client.ts             client server-only
  lib/api/errors.ts             ApiError + bảng mã lỗi → câu tiếng Việt
  lib/session/                  cấu hình iron-session, refresh một lần
  lib/format/                   giờ theo múi giờ sân, tiền
  lib/actions/                  kiểu ActionResult, helper idempotency
  components/ui/                shadcn
  components/<feature>/         thành phần theo tính năng
  e2e/                          Playwright + helper Mailpit
```

## Thứ tự và phụ thuộc

| Slice | Nội dung | Cần từ plan backend |
| --- | --- | --- |
| F0 | Cài skill, `PRODUCT.md` | — |
| F1 | Công cụ, token, landing | — |
| F2 | Nền BFF: type, client, phiên, proxy | Task 2, 3, 5, 11 |
| F3 | Xác thực | Task 4 (Mailpit) |
| F4 | Onboarding, hồ sơ, cài đặt | Task 5 |
| F5 | Khám phá kèo và sân | Task 8, 9 |
| F6 | Tham gia miễn phí, hoạt động, thông báo | Task 5, 10 |
| F7 | Host: đơn tổ chức, tạo và quản lý kèo | Task 5, 9 |
| F8 | Kèo có phí: chuyển khoản, hủy, hoàn tiền | — |
| F9 | Điểm danh, đánh giá, phòng chat, báo cáo, chặn | Task 10 |
| F10 | Admin | Task 6 |
| F11 | PWA, analytics, cổng a11y/hiệu năng, E2E trên CI | Task 7 nên xong trước pilot |

F0 và F1 chạy song song với plan backend ngay được. F2 trở đi cần `docs/api/openapi.json`.

## Review Focus

1. **Hai request cùng lúc với access token hết hạn** (hai tab, hoặc nhiều Server Component): backend thu hồi cả họ phiên khi refresh token bị dùng lại, nên chỉ được gọi refresh một lần và người dùng không bị đăng xuất → test ở F2.
2. **Bấm hai lần hoặc thử lại sau lỗi mạng** ở tham gia kèo/báo chuyển khoản: không tạo lượt trùng, vì cùng một `Idempotency-Key` → test ở F2 và E2E ở F6.
3. **`/login?next=https://evil.example`**: chỉ chấp nhận đường dẫn nội bộ → test ở F3.
4. **Giờ kèo khi trình duyệt ở múi giờ khác**: luôn hiển thị theo `venue.timeZone` → test ở F2.
5. **Tên kèo/sân tiếng Việt dài có dấu ở 360px**: không tràn ngang, không cắt dấu → kiểm tra tự động trong mọi spec Playwright (F1 tạo helper, các slice dùng lại).

---

### Task F0: Cài hai skill và tạo ngữ cảnh sản phẩm

**Files:**
- Create: `PRODUCT.md` (gốc repo, do `/impeccable init` ghi), file skill do trình cài đặt tạo dưới `.claude/skills/` và `.agents/skills/`
- Modify: `src/web/package.json` (`engines.node` → `>=22`)

- [x] **Step 1: Chuyển máy local sang Node 22 LTS** — xong 2026-12-03 (22.23.5 qua nvm).

Run: `node --version` → Expected: `v22.x`.

- [x] **Step 2: Cài impeccable ở phạm vi dự án** — xong 2026-12-03 (impeccable 4.13.1, nhánh `infra/agents-scaffold-refresh`; hook chuyển vào `.claude/settings.json`; telemetry tắt).

Run (gốc repo): `npx impeccable install --providers=claude,codex --scope=project`
Rồi tải lại Claude Code và chạy `/impeccable doctor` → Expected: không báo lỗi cài đặt.

- [x] **Step 3: ~~Cài taste-skill cho Claude Code~~** — bỏ qua (xem cập nhật 2026-12-03 ở mục "Vai trò của hai skill").

Run: `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"`
Expected: skill `design-taste-frontend` xuất hiện trong danh sách skill sau khi tải lại. (Hiện skill chỉ có ở `~/.codex/skills`, là bản cũ.) Đọc `SKILL.md` của bản vừa cài để dùng đúng tên lệnh/tham số của phiên bản đó.

- [x] **Step 4: Chạy `/impeccable init`** (xong 2026-12-04: `PRODUCT.md`; thêm khu vực pilot TP.HCM, nhận diện thị giác giao cho F1) với các câu trả lời đã chốt sau, nguồn là `docs/PRODUCT_BLUEPRINT.md` và `docs/PRD.md`:

- Loại bề mặt: ứng dụng sản phẩm (không phải trang thương hiệu), trừ `/`.
- Người dùng: người chơi cầu lông phong trào tại Việt Nam, dùng điện thoại, thường thao tác khi đang di chuyển hoặc ở sân; Host là cùng tài khoản đó khi tổ chức kèo; Admin dùng desktop.
- Việc cần làm: tìm kèo hợp trình độ và khu vực, đánh giá nhanh độ tin cậy của kèo và Host, tham gia, chuyển khoản, đến chơi, đánh giá.
- Giọng điệu: thẳng, rõ, thân thiện; ưu tiên thông tin giúp quyết định (giờ, sân, trình độ, số chỗ, phí) hơn trang trí.
- Không giống: ứng dụng đặt sân chung chung, dashboard SaaS gradient tím, giao diện gamification (huy hiệu, bảng xếp hạng).

- [x] **Step 5: Commit** — `git add PRODUCT.md .claude/skills .agents/skills src/web/package.json && git commit -m "chore(web): install design skills and record product context"`

---

### Task F1: Công cụ, token thiết kế và landing

**Files:**
- Modify: `src/web/package.json`, `app/layout.tsx`, `next.config.ts`, `eslint.config.mjs`, `.github/workflows/ci.yml` (thêm `npm run test`)
- Create: `postcss.config.mjs`, `components.json`, `app/globals.css` (thay `app/styles.css`), `lib/utils.ts`, `vitest.config.ts`, `playwright.config.ts`, `e2e/support/layout.ts`, `e2e/landing.spec.ts`
- Move: `app/page.tsx` → `app/(marketing)/page.tsx`
- Create: `DESIGN.md` (do `/impeccable document` ghi), `docs/ARCHITECTURE_DECISIONS.md` thêm **ADR-021**

**Interfaces:**
- Produces: script `test` (`vitest run`), `e2e` (`playwright test`); token màu/typography/spacing dưới dạng biến CSS trong `app/globals.css` (`@theme`), ánh xạ sang biến của shadcn.
- Produces: `e2e/support/layout.ts` → `expectNoHorizontalOverflow(page: Page): Promise<void>` (assert `scrollWidth <= clientWidth` của `documentElement`) và `VIEWPORTS = { mobile: {width: 360, height: 740}, tablet: {width: 768, height: 1024}, desktop: {width: 1280, height: 800} }`.

- [x] **Step 1: Nâng Next và cài công cụ** — xong 2026-12-04: Next 16.5.0, React 19.3, Tailwind 4.3, shadcn (base-nova), Vitest 5, Playwright 1.65 + axe; `npm audit` sạch (cả dev).

`next` và `eslint-config-next` lên bản 16.x mới nhất; cài `tailwindcss@4 @tailwindcss/postcss`, khởi tạo shadcn (`npx shadcn@latest init`, style mặc định, biến CSS bật), cài `vitest`, `@playwright/test`, `@axe-core/playwright`.
Run: `npm audit --omit=dev` → Expected: không còn lỗ hổng mức high/critical (hiện có 3 high, 1 critical).

- [x] **Step 2: Viết spec landing (fail)** — xong 2026-12-04: TC2/TC3 fail đúng chỗ (nút chết); helper `e2e/support/{layout,a11y}.ts`; bảng `docs/qa-automation-coverage.md`.

`e2e/landing.spec.ts`: ở cả ba viewport, `/` có đúng một `h1`; có liên kết "Tìm kèo" dẫn tới `/matches` và "Đăng ký" dẫn tới `/register` (hai nút hiện tại là nút chết); `expectNoHorizontalOverflow`; quét axe không có vi phạm `serious`/`critical`.

- [x] **Step 3: Dùng impeccable dựng landing** — xong 2026-12-04: hướng "Mặt sân" (người dùng chọn trên trang quyết định; lượt gieo chạy rút gọn vì telemetry tắt), build bằng code vì không có công cụ sinh ảnh; brief tại `.impeccable/surfaces/`. Hero chỉ còn một nút chính "Tìm kèo"; "Đăng ký" là liên kết ngay dưới (phần kết giữ cả hai nút). (`/impeccable shape` cho `/`, rồi `critique` và `polish`; taste-skill không còn dùng, xem cập nhật 2026-12-03). Nội dung lấy từ `docs/PRODUCT_BLUEPRINT.md`; không bịa số liệu, lời chứng thực hay logo đối tác. Màu khởi điểm là xanh `#0b6e4f` đang dùng; skill được đề xuất điều chỉnh.

- [x] **Step 4: Chạy `/impeccable document`** — xong 2026-12-04: `DESIGN.md` + `.impeccable/design.json`; font Barlow Condensed + Be Vietnam Pro, cả hai có subset `vietnamese`. để ghi token và nguyên tắc vào `DESIGN.md`; đưa token vào `app/globals.css`. Kiểm tra font đã chọn có `subsets: ['vietnamese']`.

- [x] **Step 5: Cổng** — xong 2026-12-04: `impeccable detect` sạch; finish review của impeccable thay cho `audit` (một vòng fix 8 mục, đều resolved); baseline xanh; `npm run e2e` 15/15. — `npx impeccable detect app` sạch; `/impeccable audit /` không còn P0/P1; baseline xanh; `npm run e2e -- landing` PASS.

- [x] **Step 6: Ghi ADR-021** — xong 2026-12-04. — BFF + iron-session; lý do: token không lộ cho JavaScript, backend dùng Bearer nên không cần CORS; danh sách dependency mới và lý do từng cái; ràng buộc một instance web; giao diện sáng; họ icon lucide.

- [x] **Step 7: Commit** — xong 2026-12-04 (nhánh `frontend/f1-foundation`, hai commit: công cụ + landing).

---

### Task F2: Nền BFF — type, client, phiên, proxy

**Files:**
- Create: `lib/api/schema.d.ts` (sinh), `lib/api/client.ts`, `lib/api/errors.ts`, `lib/session/session.ts`, `lib/session/refresh.ts`, `lib/format/datetime.ts`, `lib/format/money.ts`, `lib/actions/result.ts`, `lib/actions/idempotency.ts`, `lib/navigation.ts`, `proxy.ts`
- Test: file `*.test.ts` cạnh từng file trên
- Modify: `package.json` (script `api:types`), `.env.example`, `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `docs/api/openapi.json`; `GET /api/v1/me`; `POST /api/v1/auth/refresh` trả `{accessToken, accessExpiresAt, refreshToken, refreshExpiresAt}`.
- Produces:
  - `npm run api:types` = `openapi-typescript ../../docs/api/openapi.json -o lib/api/schema.d.ts`; CI chạy lại và `git diff --exit-code lib/api/schema.d.ts`.
  - `api(): Promise<Client<paths>>` (server-only, `openapi-fetch`): gắn `Authorization: Bearer` từ phiên nếu có và chuyển tiếp nguyên header `X-Forwarded-For` của request đến. Với operation mà OpenAPI khai báo `security: [{}, {bearerAuth: []}]` (ví dụ `GET /matches/{matchID}`), API trả 401 `invalid_access_token` nếu token đính kèm đã hỏng hoặc hết hạn: `api()` gọi lại **một lần** không kèm `Authorization` để trang công khai vẫn hiển thị. Test: token hết hạn + route công khai → hai lần gọi, lần hai không có header `Authorization`.
  - `class ApiError { status: number; code: string; message: string; requestId: string }`; `unwrap<T>(result): T` ném `ApiError`; `messageFor(code: string): string` (tiếng Việt; mã lạ → `Đã có lỗi xảy ra. Vui lòng thử lại.`).
  - `type SessionData = { accessToken: string; accessExpiresAt: string; refreshToken: string; refreshExpiresAt: string; accountId: string }`; `getSession(): Promise<IronSession<SessionData>>`; cookie `bh_session`, `httpOnly`, `sameSite: 'lax'`, `secure` khi production, `maxAge` 30 ngày, mật khẩu từ `SESSION_SECRET` (≥32 ký tự, thiếu thì không khởi động).
  - `refreshOnce(refreshToken: string, call: (token: string) => Promise<Tokens>): Promise<Tokens>`.
  - `safeNext(value: string | null | undefined): string`.
  - `formatMatchTime(startAt: string, endAt: string, timeZone: string): string`; `formatMoney(minor: number, currency: string): string`.
  - `type ActionResult<T = void> = { ok: true; data: T } | { ok: false; code: string; message: string; fieldErrors?: Record<string, string> }`; `toActionError(error: unknown): ActionResult<never>`.
  - `useIdempotencyKey(): { key: string; renew(): void }` (client hook; `key` giữ nguyên giữa các lần render và các lần thử lại, chỉ đổi khi gọi `renew()` sau khi thành công).

**Quy tắc của `proxy.ts`:**
- Có phiên và `accessExpiresAt` còn dưới 60 giây → gọi `refreshOnce`; ghi cookie mới vào response **và** ghi đè header `cookie` của request chuyển tiếp (`NextResponse.next({ request: { headers } })`) để Server Component trong chính request đó đọc được phiên mới.
- Refresh thất bại → xóa cookie; route cần đăng nhập thì chuyển về `/login?next=<đường dẫn hiện tại>`.
- Route công khai: `/`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/matches`, `/matches/[matchId]`, `/venues`, `/venues/[venueId]`. Mọi route khác cần phiên.
- Tài khoản không có quyền Admin vào `/admin/*` → `notFound()` trong layout `(admin)` (dựa trên `permissions` của `GET /me`), không phải trang 403.

- [x] **Step 1: Viết test (fail)**

```ts
// lib/session/refresh.test.ts
test('concurrent refreshes with the same token call the API once', async () => {
  const call = vi.fn(async () => tokens('new'))
  const results = await Promise.all(Array.from({ length: 5 }, () => refreshOnce('old', call)))
  expect(call).toHaveBeenCalledTimes(1)
  expect(new Set(results.map((r) => r.refreshToken))).toEqual(new Set(['new-refresh']))
})
test('a late request with the rotated token reuses the result for 30 seconds', async () => {
  vi.useFakeTimers()
  const call = vi.fn(async () => tokens('new'))
  await refreshOnce('old', call)
  vi.advanceTimersByTime(29_000)
  await refreshOnce('old', call)
  expect(call).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(2_000)
  await refreshOnce('old', call)
  expect(call).toHaveBeenCalledTimes(2)
})
test('a failed refresh is not cached', async () => {
  const call = vi.fn().mockRejectedValueOnce(new Error('revoked')).mockResolvedValueOnce(tokens('new'))
  await expect(refreshOnce('old', call)).rejects.toThrow('revoked')
  await expect(refreshOnce('old', call)).resolves.toBeDefined()
})

// lib/navigation.test.ts
test.each([
  ['/matches/abc', '/matches/abc'],
  ['https://evil.example', '/matches'],
  ['//evil.example', '/matches'],
  ['/\\evil.example', '/matches'],
  [null, '/matches'],
])('safeNext(%s) -> %s', (input, expected) => expect(safeNext(input)).toBe(expected))

// lib/format/datetime.test.ts — chạy với TZ=America/New_York
test('match time uses the venue time zone, not the runtime zone', () => {
  expect(formatMatchTime('2026-12-05T12:00:00Z', '2026-12-05T14:00:00Z', 'Asia/Ho_Chi_Minh'))
    .toBe('Thứ Bảy, 05/12/2026 · 19:00–21:00')
})

// lib/format/money.test.ts
// Intl chèn khoảng trắng không ngắt (U+00A0) trước ký hiệu tiền; formatMoney giữ nguyên ký tự đó.
test('VND has no minor unit', () => expect(formatMoney(50000, 'VND')).toBe('50.000 ₫'))
```

Thêm: `messageFor` có câu tiếng Việt cho **mọi** mã trong `enum` của `ErrorBody.error.code` (test đọc `docs/api/openapi.json` và liệt kê mã còn thiếu); `useIdempotencyKey` giữ nguyên `key` qua 3 lần render và đổi sau `renew()`; test `proxy`: phiên sắp hết hạn → response có `Set-Cookie: bh_session=…` và request chuyển tiếp mang cookie mới; không có phiên vào `/activity` → redirect `/login?next=%2Factivity`; không có phiên vào `/matches` → đi tiếp.

- [x] **Step 2: Chạy để thấy fail** — `npm run test` → FAIL (module chưa có).
- [x] **Step 3: Cài đặt** theo các chữ ký trên. Tra context7 cho `iron-session` (API `getIronSession`, `sealData`) và `/vercel/next.js` (proxy) trước khi viết.
- [x] **Step 4: Chạy lại** — baseline xanh.
- [x] **Step 5: Commit** — `git commit -am "feat(web): add BFF session, typed API client and request proxy"`

---

### Task F3: Xác thực

**Routes:** `/register`, `/verify-email`, `/login`, `/forgot-password`, `/reset-password`; nút đăng xuất trong khung ứng dụng.

**Files:**
- Create: `app/(auth)/layout.tsx`, một thư mục cho mỗi route (`page.tsx` + `actions.ts`), `components/auth/*`, `e2e/support/mailpit.ts`, `e2e/support/accounts.ts`, `e2e/auth.spec.ts`

**Interfaces:**
- Consumes: `POST /auth/register`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`; email dev qua Mailpit (`http://localhost:8025`), link dạng `/verify-email?token=…` và `/reset-password?token=…`.
- Produces: `e2e/support/mailpit.ts` → `latestLink(recipient: string, pathPrefix: '/verify-email' | '/reset-password'): Promise<string>`; `e2e/support/accounts.ts` → `createVerifiedAccount(page): Promise<{ email: string; password: string }>` (các slice sau dùng lại). Email sinh theo mẫu `e2e-<worker>-<timestamp>-<n>@example.com`; cấu hình Playwright đặt `X-Forwarded-For` riêng cho từng worker (xem Global Constraints) để không chạm giới hạn 10 đăng ký/giờ/nguồn.

**Quy tắc màn hình:**
- Mật khẩu 12–128 ký tự (D-10), kiểm tra ở client để báo sớm, server vẫn là nguồn quyết định.
- `/verify-email` tự gửi token khi mở; thành công → `/login` kèm thông báo; token hết hạn/đã dùng → hiển thị form gửi lại.
- Đăng nhập khi email chưa xác minh → hiện hành động "Gửi lại email xác minh"; gửi lại quá nhanh → hiện thông báo từ `messageFor` (không lộ chi tiết giới hạn).
- `/forgot-password` luôn hiện cùng một thông báo dù email có tồn tại hay không.
- Sau đăng nhập chuyển tới `safeNext(next)`.

- [x] **Step 1: Viết `e2e/auth.spec.ts` (fail)**

- đăng ký → lấy link từ Mailpit → mở link → đăng nhập → tới `/matches`, thấy tên tài khoản trong khung;
- đăng nhập sai mật khẩu → thông báo lỗi tiếng Việt, vẫn ở `/login`;
- `/login?next=https://evil.example` rồi đăng nhập → URL cuối là `/matches`;
- quên mật khẩu → link từ Mailpit → đặt mật khẩu mới → đăng nhập bằng mật khẩu mới thành công, mật khẩu cũ thất bại;
- đăng xuất → vào `/activity` bị chuyển về `/login?next=%2Factivity`;
- mỗi route: `expectNoHorizontalOverflow` ở 360px và axe không có vi phạm `serious`/`critical`.

- [x] **Step 2–3: Design Loop** cho 5 route (luồng `shape`: "đăng ký và xác minh email", "đăng nhập và khôi phục mật khẩu").
- [x] **Step 4: Commit** — `git commit -am "feat(web): add registration, verification, login and password reset"`

**Lệch so với kế hoạch (2026-12-04):**
- Một file `app/(auth)/actions.ts` dùng chung cho 5 route thay vì `actions.ts` riêng từng route: các action dùng chung kiểu `FormState` và luồng gửi lại email, tách ra chỉ nhân bản import.
- Job E2E có API thật trên CI (Step 5 của F11) được kéo lên F3 theo quyết định của người dùng: job `web` khởi động Postgres, Redis, Mailpit và API rồi chạy `npm run e2e`.
- Đăng xuất về `/login?logged-out=1` (có thông báo "Bạn đã đăng xuất.") thay vì về trang chủ; test vẫn kiểm tra `/activity` chuyển về `/login?next=%2Factivity`.
- `/matches` là trang tạm (F5 thay bằng danh sách thật) để có đích sau đăng nhập.

---

### Task F4: Onboarding, hồ sơ, cài đặt

**Routes:** `/onboarding`, `/profile`, `/players/[playerId]`, `/settings`.

**Interfaces:**
- Consumes: `GET/PUT /me/onboarding`, `POST /me/onboarding/complete`, `GET /players/{playerID}`, `GET/PUT /me/notification-preferences`, `GET /me/blocks`, `DELETE /me/blocks/{accountID}`, `GET /me`.
- Produces: `components/players/PlayerSummary` (tên hiển thị, trình độ, chỉ số tin cậy) dùng lại ở F5, F7, F9.

**Quy tắc màn hình:**
- Onboarding nhiều bước, lưu nháp sau mỗi bước bằng `PUT /me/onboarding`; rời đi và quay lại thì tiếp tục đúng bước.
- Người chưa hoàn tất onboarding vẫn duyệt được kèo; khi bấm tham gia hoặc tạo kèo thì được đưa tới `/onboarding?next=…`.
- `/settings`: bật/tắt nhắc qua email, danh sách đã chặn (bỏ chặn), đăng xuất.
- Chưa có upload ảnh đại diện (object storage chưa chọn): dùng avatar chữ cái đầu.

- [x] **Step 1: Viết `e2e/onboarding.spec.ts` (fail)** — hoàn tất onboarding từ tài khoản mới; tải lại giữa chừng vẫn giữ dữ liệu đã nhập; `/players/{id}` của chính mình hiển thị trình độ vừa khai; tắt nhắc email rồi tải lại vẫn tắt; kiểm tra tràn ngang và axe.
- [x] **Step 2–3: Design Loop** (luồng: "khai hồ sơ lần đầu", "xem hồ sơ người chơi"; chạy `/impeccable onboard /onboarding`).
- [x] **Step 4: Xác minh sửa hồ sơ sau onboarding** — gọi `PUT /me/onboarding` với tài khoản đã hoàn tất. Nếu backend chấp nhận, `/profile` có nút sửa dùng lại form onboarding; nếu từ chối, `/profile` chỉ đọc và ghi một mục backlog qua Serena (`backlog/players-profile-edit`).
- [x] **Step 5: Commit** — `git commit -am "feat(web): add onboarding, profile and settings"`

**Lệch so với kế hoạch (2026-12-04):**
- Step 4: backend chấp nhận `PUT /me/onboarding` sau khi hoàn tất, trừ ngày sinh (D-10 khoá ngày sinh). Sửa hồ sơ là route riêng `/profile/edit` dùng lại các nhóm trường của onboarding, ngày sinh chỉ hiển thị; không cần backlog `players-profile-edit`.
- Đăng xuất chuyển từ header vào `/settings` (quyết định của người dùng); header hiện avatar + tên → `/profile` và "Cài đặt".
- Đăng nhập không có `?next=`: hồ sơ chưa hoàn tất → `/onboarding`, đã hoàn tất → `/matches` (quyết định của người dùng).
- Khu vực chơi: ô nhập tự do kèm gợi ý (datalist) lấy từ khu vực của các sân đã công bố (quyết định của người dùng).
- Sửa lỗi backend trong cùng slice: `players` kiểm độ dài tên/khu vực theo ký tự (rune) thay vì byte, khớp `char_length` của DB; tên tiếng Việt có dấu trước đây bị từ chối sớm.
- `/matches` tạm vẫn là trang giữ chỗ; F5 phải giữ lời nhắc tạo hồ sơ (`OnboardingPrompt`) và thông báo `?onboarded=1`.
- Thêm `app/(app)/error.tsx` để lỗi tải dữ liệu vẫn giữ khung ứng dụng.

---

### Task F5: Khám phá kèo và sân

**Routes:** `/matches` (danh sách + bộ lọc + gợi ý), `/matches/[matchId]`, `/venues`, `/venues/[venueId]`.

**Interfaces:**
- Consumes: `GET /matches` (keyset `cursor`, sắp theo giờ bắt đầu), `GET /matches/{matchID}`, `GET /recommendations/matches`, `GET /venues`, `GET /venues/{venueID}`, `GET /players/{playerID}` (thông tin Host).
- Produces: `components/matches/MatchCard`, `MatchFacts` (giờ theo múi giờ sân, sân, trình độ `minLevel–maxLevel`, `occupied/capacity`, phí, cọc), `MatchStatusBadge`; route handler `GET /api/bff/matches` cho cuộn vô hạn bằng TanStack Query.

**Quy tắc màn hình:**
- Bộ lọc nằm trên URL (`searchParams`) để chia sẻ và quay lại được; tham số lọc lấy đúng theo OpenAPI.
- Người đã đăng nhập và xong onboarding thấy khối "Gợi ý cho bạn" kèm **lý do** từng gợi ý từ response (V1 phải giải thích được). Lý do `SAME_AREA` hiển thị là "Cùng khu vực" — không ghi "gần bạn" vì backend so khu vực, không tính khoảng cách.
- Chi tiết kèo hiển thị đủ mọi trạng thái trừ `DRAFT`: `OPEN`, `FULL` ("Đã đủ người"), `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
- `courtAttestation.bookingGuaranteed` luôn là `false`: hiển thị rõ "Host tự xác nhận đã có sân; Badminton Hub không bảo đảm việc đặt sân".
- Chưa có bản đồ (nhà cung cấp chưa chọn): hiển thị địa chỉ dạng chữ.

- [x] **Step 1: Viết `e2e/discovery.spec.ts` (fail)** — khách xem được danh sách và chi tiết; danh sách sắp theo giờ bắt đầu tăng dần; lọc theo khu vực thay đổi URL và kết quả; cuộn tải trang tiếp theo không trùng kèo; kèo có tiêu đề 120 ký tự tiếng Việt có dấu không gây tràn ngang ở 360px; kèo đã hủy vẫn mở được và hiện trạng thái hủy; giờ hiển thị theo múi giờ sân khi trình duyệt đặt `timezoneId: 'America/New_York'`.
- [x] **Step 2–3: Design Loop** (luồng: "tìm và đánh giá một kèo"; `/impeccable onboard /matches` cho trạng thái không có kết quả).
- [x] **Step 4: `/impeccable extract`** rồi commit — `git commit -am "feat(web): add match and venue discovery with explained recommendations"`

**Lệch so với kế hoạch (2026-12-04):**
- Hình dạng màn hình (người dùng chọn): chip thời gian Hôm nay / Ngày mai / Cuối tuần / Tất cả luôn hiện, các bộ lọc khác trong "Bộ lọc (n)"; 3 gợi ý đầu trang (1 nổi bật viền vàng + 2), ẩn khi đang lọc; không lọc sẵn theo trình độ, có lối tắt "Hợp trình độ của tôi" trong bảng lọc.
- `from`/`to` trên URL là ngày theo lịch Việt Nam (`YYYY-MM-DD`, `to` tính cả ngày); BFF đổi sang mốc giờ UTC cho API. URL không chuẩn (trường rỗng, khoảng trình độ đảo ngược) được chuyển hướng về URL chuẩn; khoảng trình độ đảo ngược được đổi chỗ thay vì bỏ.
- Trang 12 kèo; cuộn vô hạn có nút "Xem thêm kèo" dự phòng.
- Trang sân dẫn tới `/matches?area=…` vì `GET /matches` không lọc theo sân.
- `getVenueAreas` đọc mọi trang `/venues` (tối đa 10 trang × 100) để ô khu vực không bị cắt ở 100 sân.
- Header chưa có mục "Sân"; `/matches` có liên kết "Xem các sân" cạnh tiêu đề. Khách thấy lời mời đăng ký ở chỗ của "Gợi ý cho bạn".
- E2E cần dữ liệu thật: `e2e/support/global-setup.ts` tạo một admin mỗi lần chạy (`cmd/bootstrap-admin`, cần `DATABASE_URL` và `IDENTITY_TOKEN_SECRET` của API), `e2e/support/seed.ts` tạo sân, Host và kèo qua API; mỗi test dùng khu vực riêng.
- Critique (29/40): đã sửa F1 (thẻ co theo nội dung), F2, F4–F6, F8–F11, F13, F15–F18, F20–F26. Để lại: F3 (trên điện thoại gợi ý vẫn đứng trước chip thời gian; đã ngắn hơn nhờ F4), F7 (khu vực trên `/venues` vẫn là chip, chưa thống nhất với ô chọn), F12 (vị trí nút tham gia — quyết định ở F6), F14 (giờ lặp ở đầu trang và bảng), F19 (chip "Hợp trình độ của tôi" ngoài bảng lọc), F27–F28 (thành tích Host trên thẻ nổi bật, khung sân).
- `/impeccable extract`: `PageTitle` (h1 của 11 trang) và `NotFoundPanel` (3 trang không tìm thấy) vào `components/app/`; DESIGN.md thêm phần Page frame và Discovery.

---

### Task F6: Tham gia miễn phí, hoạt động, thông báo

**Routes:** hành động trên `/matches/[matchId]`, `/activity`, `/notifications`.

**Interfaces:**
- Consumes: `POST /matches/{matchID}/join`, `GET /matches/{matchID}/participation`, `POST /participations/{participationID}/cancel`, `GET /me/activity?view=upcoming|history|hosted`, `GET /me/notifications` (cursor), `POST /notifications/{notificationID}/read`.
- Produces: `components/matches/JoinPanel` (nhận `match` và `participation | null`); route handler `GET /api/bff/notifications` (poll 60 giây cho huy hiệu chưa đọc).

**Quy tắc màn hình:**
- `JoinPanel` suy ra từ trạng thái server: chưa tham gia → nút "Tham gia" (hoặc "Xin tham gia" khi `joinMode` cần duyệt); `REQUESTED` → "Đang chờ Host duyệt"; `JOINED` → "Bạn đã tham gia" + hủy; bị từ chối → hiện `decisionReason`.
- Trong lúc chờ server: nút khóa và hiện tiến trình; **không** đổi sang "đã tham gia" trước khi có phản hồi.
- `match_full` → "Kèo đã đủ người"; `match_not_open` → "Kèo không còn nhận người".
- Hủy tham gia hiển thị quy tắc 6 giờ trước khi xác nhận.
- Thông báo dẫn tới `ActionPath` do backend phát (`/matches/{id}`, `/payments`).

- [x] **Step 1: Viết `e2e/join.spec.ts` (fail)** — tham gia kèo miễn phí → `/activity` (Sắp tới) có kèo; bấm "Tham gia" hai lần liên tiếp → server chỉ ghi một lượt (kiểm tra `occupied` tăng đúng 1); hai người cùng tranh chỗ cuối → một người thấy "Kèo đã đủ người"; kèo cần duyệt → trạng thái chờ; hủy → kèo sang Lịch sử; thông báo mới làm huy hiệu tăng và đánh dấu đã đọc làm huy hiệu giảm.
- [x] **Step 2–3: Design Loop** (luồng: "tham gia một kèo", "theo dõi hoạt động của tôi"; `/impeccable onboard /activity`).
- [x] **Step 4: Commit** — `git commit -am "feat(web): add join flow, activity and notifications"`

**Lệch so với kế hoạch (2026-12-07):**
- Hình dạng màn hình (người dùng chọn): chỉ kèo miễn phí (không phí, không cọc) tham gia được trên web; kèo có phí hiện phí và ghi chú, bật ở F8 cùng luồng chuyển khoản. Chuông có huy hiệu ở header + trang `/notifications`. Hủy là khối mở ngay trong panel (không modal) với 3 lý do có sẵn + "Lý do khác". Hoạt động là ba tab dạng liên kết trong URL (`/activity`, `?view=history`, `?view=hosted`).
- Sửa backend (kèm test tích hợp): `GET /me/notifications` trước đây hiện ngay cả lời nhắc 24 giờ/2 giờ vừa được tạo lúc tham gia, và lời nhắc vẫn còn sau khi hủy. Nay danh sách chỉ gồm thông báo đã đến giờ (`scheduled_at <= now`), sắp và phân trang theo `scheduled_at`, bỏ thông báo đã hủy; hủy tham gia ẩn luôn lời nhắc trong ứng dụng chưa đến giờ. `createdAt` trong API là giờ thông báo hiện ra (OpenAPI đã cập nhật).
- API không có số chưa đọc: chuông đếm trong 10 thông báo mới nhất và ghi "9+" khi quá 9; hỏi lại mỗi 60 giây và mỗi lần đổi trang.
- Kèo "vào ngay" chặn người ngoài khoảng trình độ (đúng backend và PRD: chỉ chuyển thành yêu cầu khi Host bật duyệt); panel giải thích và dẫn tới kèo hợp trình độ.
- Mở thông báo là một Server Action: đánh dấu đã đọc rồi chuyển tới `actionPath` lấy từ phản hồi API, chỉ nhận đường dẫn nội bộ. Thông báo trỏ tới một kèo hiển thị thêm tên và giờ kèo (nội dung API giống nhau cho mọi kèo).
- Header: dưới 1024px chỉ còn biểu tượng (tên cho trình đọc màn hình), dưới 640px wordmark chỉ còn quả cầu, để năm mục 44px vừa 360px.
- E2E: các assert ngay sau tham gia/hủy chờ tối đa 15 giây; ở máy local, 10 worker cùng băm mật khẩu làm Next phản hồi chậm hơn 5 giây mặc định.
- Critique (27/40; detector 0 phát hiện): đã sửa F1 (dải "Tham gia" ở đầu trang trên điện thoại), F2 (focus và thông báo kết quả), F3, F4, F6 (in giờ hạn hủy), F7, F8, F9, F10, F12, F14, F15, F16, F20, F21, F23. Để lại: F5 (quy tắc trình độ, xem trên), F11 (`/register?next=` chưa đi xuyên qua xác minh email), F13 (API Hoạt động chưa có số chỗ/yêu cầu chờ cho Host — F7), F17 (API bắt buộc lý do khi rút yêu cầu), F18 (tiêu đề panel cho Host), F19 (đã ghi panel hành động vào DESIGN.md thay vì đổi viền), F22 (API không có "đánh dấu tất cả đã đọc"), F24 (chưa rõ quy tắc hết hạn yêu cầu).
- Review độc lập: đã sửa focus rơi về `<body>` sau khi hủy (nay về dòng "Bạn đã hủy tham gia kèo này"; E2E kiểm tra focus sau tham gia và sau hủy); hủy lời nhắc theo thời điểm hủy (`occurredAt`) chứ không theo lúc outbox xử lý (test tích hợp mới); migration 0018 thêm index `notifications_inbox_idx (recipient_id, scheduled_at DESC, id) WHERE channel='IN_APP'` cho thứ tự hộp thư mới. Để lại: nếu `JoinedHandler` lỗi và được thử lại sau khi đã hủy, lời nhắc được tạo sau lần hủy và không bị ẩn (module thông báo không đọc được trạng thái lượt tham gia; cần một kiểm tra qua contract).
- Phát hiện ngoài phạm vi, chưa sửa: `Measurement.ApplyRetention` (`internal/modules/recommendations/recommendations.go`) viết `$1-interval '90 days'`, Postgres suy `$1` là interval nên lượt bảo trì R2 lỗi mỗi phút ("operator does not exist: timestamp with time zone < interval") và các bước sau nó (dọn outbox, dọn bản ghi rate-limit có email) không chạy. Sửa: `$1::timestamptz - interval …` kèm test tích hợp.

---

### Task F7: Host — đơn tổ chức, tạo và quản lý kèo

**Routes:** `/profile/organizer`, `/matches/new`, `/matches/[matchId]/edit`, `/matches/[matchId]/manage`.

**Interfaces:**
- Consumes: `POST /organizer-applications`, `GET /me/organizer-application`, `POST /matches`, `PUT /matches/{matchID}`, `PATCH /matches/{matchID}`, `POST /matches/{matchID}/publish`, `POST /matches/{matchID}/cancel`, `GET /matches/{matchID}/participants`, `POST …/participants/{participationID}/approve|reject|remove`, `GET /venues`, `GET /players/{playerID}`.

**Quy tắc màn hình:**
- Không có quyền `matches.publish.own` → `/matches/new` dẫn tới `/profile/organizer` với trạng thái đơn (chưa nộp, đang chờ, bị từ chối kèm lý do, đã duyệt).
- Tạo kèo là nháp trước, đăng sau: form lưu `DRAFT`, bước xem lại rồi `publish`. Host phải tự tích xác nhận đã có sân.
- `/manage`: danh sách người tham gia theo trạng thái; tên lấy từ `GET /players/{id}` (response participants chỉ có `playerId`); duyệt/từ chối/loại yêu cầu nhập lý do khi backend đòi; hủy kèo có bước xác nhận nêu hậu quả hoàn tiền.
- Sau giờ bắt đầu các nút duyệt bị ẩn (backend trả `match_not_open`).

- [x] **Step 1: Viết `e2e/host.spec.ts` (fail)** — tài khoản thường thấy trạng thái đơn và nộp được đơn; sau khi Admin duyệt (helper gọi API), tạo nháp → sửa → đăng → kèo xuất hiện ở `/matches`; nháp không xuất hiện công khai; duyệt một yêu cầu → người chơi thấy "Bạn đã tham gia"; từ chối kèm lý do → người chơi thấy lý do; hủy kèo → trạng thái `CANCELLED` ở chi tiết.

Helper Admin: `e2e/support/admin.ts` → `createAdmin(): Promise<Session>` đăng ký tài khoản rồi chạy `go run ./cmd/bootstrap-admin` với `ADMIN_ACCOUNT_ID` và `ADMIN_BOOTSTRAP_RATIONALE=e2e`.

- [x] **Step 2–3: Design Loop** (luồng: "đăng ký làm người tổ chức", "tạo và đăng một kèo", "quản lý người tham gia").
- [x] **Step 4: Commit** — `git commit -am "feat(web): add organizer application, match authoring and participant management"`

**Lệch so với kế hoạch (2026-12-07):**
- Hình dạng màn hình (người dùng chọn): chỉ kèo miễn phí (form không có phí/cọc, gửi 0; phí và cọc đến ở F8 nên bước hủy kèo chưa nói tới hoàn tiền, trừ khi kèo có phí). Một form rồi trang xem lại: `/matches/new` lưu `DRAFT`, trang quản lý hiện nháp như người chơi sẽ thấy với "Đăng kèo", "Sửa nháp", "Hủy nháp". Từ chối, mời ra và hủy kèo là panel mở ngay trong dòng (không modal) với lý do có sẵn + "Lý do khác".
- Thêm bước chọn sân trước form: tìm theo khu vực (API lọc đúng tên khu vực, nên ô có gợi ý các khu vực đang dùng) rồi chọn sân, vì sân quyết định số sân và múi giờ, và danh sách sân có thể dài. Đổi sân của nháp bỏ số sân và dấu xác nhận đã đặt sân.
- Số người tối đa giới hạn 2–40 ở web (API chỉ đòi > 0). Kết quả mỗi lệnh hiện ở đầu trang quản lý qua `?done=` (kèm tên người chơi và nhận focus) vì dòng của người chơi đã chuyển nhóm.
- Lối vào quản lý: trang kèo của Host có dải "Bạn tổ chức kèo này · Quản lý kèo" ngay dưới tiêu đề (nút trong panel tham gia F6 bỏ đi), và dòng ở "Tôi tổ chức" mở thẳng trang quản lý (join.spec TC12 cập nhật). Header đánh dấu "Hoạt động" trên các trang của Host.
- Helper Admin: dùng admin chung từ `e2e/support/global-setup.ts` (đã có từ F5) thay cho `e2e/support/admin.ts` riêng; `seed.ts` thêm `applyToOrganize`, `reviewApplication`, `joinAs`.
- TDD: spec được viết trước nhưng không chạy để thấy nó fail trước khi có code; lần chạy đầu là sau khi dựng màn hình.
- Critique A (26/40, 0 P0): đã sửa cả 5 P1: panel từ chối chiếm cả dòng và ẩn "Duyệt"; thông báo kết quả nhận focus; kèo đã hủy có ghi chú riêng; "Đổi sân" lên đầu form; lối vào quản lý. Đã sửa thêm các P2: điền lại đơn bị từ chối, xác nhận đặt sân chuyển vào "Sân và giờ", dải "Đến phần đăng" trên điện thoại, "Sửa hoặc hủy kèo" xuống sau danh sách người, dòng yêu cầu ghi giờ gửi và "Ngoài trình độ kèo", thông báo nêu tên người chơi, header, câu đăng kèo theo cách tham gia, bỏ xác nhận khi đổi sân. Để lại: ô khu vực vẫn phải gõ đúng tên; Hoạt động và trang kèo chưa có số yêu cầu chờ (API Hoạt động không trả số này); không có tóm tắt lỗi khi nhiều ô sai; lỗi ngày/giờ có thể hiện thành hai lượt; các P3 về chữ và thứ tự ô.
- Critique B (detector 0, axe 0 trên 38 lần quét ở 390/360px): đã sửa id radio dựng từ chữ có dấu cách (`components/form/choices.tsx`, dùng vị trí), tên nút "Duyệt/Từ chối/Mời ra" kèm tên người chơi cho trình đọc màn hình, lỗi "Lý do khác" gắn với ô chữ và nhận focus, thông báo "Đã gửi đơn" nhận focus, nút "Thôi" cao 44px, `decision` kiểm tra bằng `Object.hasOwn`. Để lại: tạo nháp chưa có Idempotency-Key (API `POST /matches` không nhận), vài P3 về hint `aria-describedby` và nút xác nhận không thể hoàn tác dùng kiểu viền.

---

### Task F8: Kèo có phí — chuyển khoản, hủy, hoàn tiền

**Routes:** `/participations/[participationId]/payment`, `/payments`, `/refunds`, khối xác nhận thanh toán trong `/matches/[matchId]/manage`.

**Interfaces:**
- Consumes: `GET /participations/{participationID}/payment-obligations`, `GET …/payment-ledger`, `POST /payment-obligations/{obligationID}/transfer-reports`, `POST /transfer-reports/{reportID}/acknowledge`, `POST /transfer-reports/{reportID}/not-found`, `GET /me/refunds`, `POST /refunds/{refundID}/report-sent|confirm|dispute`, `participation.hold{status, expiresAt, transferReportedAt}`.

**Quy tắc màn hình:**
- Thanh toán là chuyển khoản ngoài nền tảng, có **ba trạng thái tách biệt**: người chơi báo đã chuyển → Host xác nhận đã nhận hoặc báo không thấy → lượt tham gia được giữ hay nhả. Không bao giờ gộp thành một nhãn "đã thanh toán".
- Đồng hồ giữ chỗ tính từ `hold.expiresAt` của server (30 phút; kéo dài tới 2 giờ sau khi báo chuyển khoản). Hết hạn → tải lại trạng thái từ server, không tự suy ra ở client.
- `/payments` (đích của thông báo): các lượt sắp tới còn nghĩa vụ chưa xong, ghép từ `GET /me/activity?view=upcoming` và nghĩa vụ của từng lượt.
- `/refunds`: Host báo đã hoàn → người chơi xác nhận đã nhận hoặc khiếu nại.
- Chưa có upload ảnh bằng chứng: chỉ nhập mã tham chiếu giao dịch dạng chữ.

- [x] **Step 1: Viết `e2e/paid.spec.ts` (fail)** — tham gia kèo có phí → thấy số tiền, đồng hồ giữ chỗ; báo chuyển khoản → trạng thái "Chờ Host xác nhận", đồng hồ kéo dài; gửi báo cáo hai lần với cùng thao tác → server ghi một báo cáo; Host xác nhận → người chơi thấy đã được xác nhận; Host báo không thấy → người chơi thấy hướng dẫn tiếp theo; Host hủy kèo → khoản hoàn xuất hiện ở `/refunds`, Host báo đã hoàn, người chơi xác nhận.
- [x] **Step 2–3: Design Loop** (luồng: "chuyển khoản giữ chỗ", "xác nhận tiền của Host", "hoàn tiền"). Ở bước `clarify` rà riêng mọi câu chữ về tiền.
- [x] **Step 4: `/impeccable extract`** rồi commit — `git commit -am "feat(web): add manual transfer, confirmation and refund flows"`

**Lệch so với kế hoạch (2026-12-08):**
- Backend thêm hai chỗ nhỏ (người dùng chọn): `GET /me/transfer-reports` (Host xem các lần báo chuyển đang chờ, lọc theo kèo) và `role`, `payerId`, `payeeId` trong `Refund`; response của kèo có `paymentInstruction` (người nhận, hướng dẫn) chỉ khi người xem là Host; người chơi đọc nó từ nghĩa vụ của mình, nơi backend đã chép sẵn. OpenAPI và `schema.d.ts` cập nhật theo.
- Kèo có phí mà không cọc (người dùng chọn "cho phép, nói rõ"): người chơi vào kèo ngay và chuyển phí trước giờ chơi; join panel và trang kèo nói điều này trước khi bấm. Form tạo kèo bắt buộc người nhận và hướng dẫn khi phí > 0; cọc không được lớn hơn phí. Trạng thái "kèo có phí, chưa thể tham gia trên web" của F6 bỏ đi (join.spec TC6 cập nhật).
- Ngay sau khi tham gia, API chưa ghi nghĩa vụ (outbox) nên ledger trả 404: link "Chuyển khoản" mang `?match=`, trang thanh toán kiểm tra lượt đó thuộc người xem rồi hiện "Đang chuẩn bị…" và tự tải lại.
- Hết giờ giữ chỗ (30 phút) không có trong E2E; countdown có unit test và sau khi hết giờ tải lại tối đa 12 lần rồi nhờ người dùng tải lại trang.
- "Chưa nhận được" khoản hoàn chỉ được ghi lại: backend không có bước tiếp theo, không thông báo, không có Admin xử lý. Màn hình nói thẳng điều này, không dùng chữ "khiếu nại".
- Critique A (khoảng 26/40, 1 P0): P0 là câu trả lời một chạm không hoàn tác được (API không có lệnh sửa hay hủy xác nhận đã nhận). Đã sửa: "Đã nhận tiền" và "Đã nhận được tiền" mở panel xác nhận, số tiền điền sẵn và đọc lại dạng tiền ("= 30.000 ₫"), hai panel loại trừ nhau. P1 đã sửa: khoản hoàn ghi mã giao dịch người chơi đã dùng (để Host biết chuyển lại cho ai); khối giữ chỗ không mâu thuẫn với trạng thái "không thấy tiền"; dải "Chuyển khoản" đầu trang trên điện thoại; câu chữ về tranh chấp không hứa quá; sao chép số tài khoản; form tiền phí chỉ mở sau khi Host xác nhận cọc.
- Critique B (15/20 theo audit; axe 0, detector 0): đã sửa `/payments` hiện số cọc còn thiếu thay vì cả khoản; điều khoản phí riêng cho kèo cần duyệt; cảnh báo khi Host xác nhận tiền của người không còn giữ chỗ (cọc sẽ thành khoản hoàn LATE_MONEY), các lần báo đó vẫn hiện trong nhóm "Đã rời" (mở sẵn); lời hủy tham gia theo số Host đã xác nhận; countdown có giới hạn; một ledger lỗi không làm hỏng cả trang. Còn lại: nút `sm` cao 40px (giữ theo hệ nút hiện có).
- Lỗ hổng backend ghi vào backlog: xác nhận đã nhận không kiểm tra nghĩa vụ đã bị hủy (`CANCELLED`).
- TDD: spec viết trước, lần chạy đầu sau khi dựng màn hình (như F7). Kết quả: paid.spec 14/14, toàn bộ E2E 106/106, vitest 200/200.

---

### Task F9: Điểm danh, đánh giá, phòng chat, báo cáo, chặn

**Routes:** `/matches/[matchId]/room`, `/matches/[matchId]/review`, khối điểm danh trong `/manage`, hộp thoại báo cáo/chặn ở hồ sơ, tin nhắn và kèo.

**Interfaces:**
- Consumes: `GET/POST /matches/{matchID}/room/messages` (trang mới nhất + `nextCursor` về tin cũ), `POST …/participants/{participationID}/attendance`, `POST /matches/{matchID}/reviews`, `POST /moderation/reports`, `PUT/DELETE /me/blocks/{accountID}`, `POST /moderation/cases/{caseID}/appeal`.
- Produces: route handler `GET /api/bff/matches/[matchId]/room` (poll 5 giây khi tab đang hiển thị, dừng khi ẩn).

**Quy tắc màn hình:**
- Phòng chat chỉ cho Host và người đã tham gia; tin nhắn 1–2000 ký tự (D-21); tin đang gửi hiển thị trạng thái "đang gửi" và chỉ vào danh sách sau khi server trả về; gửi lại dùng cùng `Idempotency-Key`.
- Điểm danh chỉ mở sau giờ bắt đầu; đánh giá chỉ mở sau khi kèo hoàn tất và cho người có mặt.
- Báo cáo chỉ gửi các field: loại đối tượng, id, người bị báo cáo, lý do, mô tả, mã bằng chứng.
- Sau khi chặn, kèo của người bị chặn biến mất khỏi gợi ý.

- [x] **Step 1: Viết `e2e/trust.spec.ts` (fail)** — hai người trong kèo nhắn qua lại và thấy tin của nhau trong 10 giây; người ngoài kèo không vào được phòng; tin 2001 ký tự bị chặn ở client với thông báo; phòng có 60 tin mở ra thấy tin mới nhất và cuộn lên tải tin cũ; Host điểm danh → người chơi đánh giá → hồ sơ Host cập nhật; báo cáo một tin nhắn thành công; chặn Host rồi kèo của Host không còn trong gợi ý.
- [x] **Step 2–3: Design Loop** (luồng: "phòng chat của kèo", "điểm danh và đánh giá sau trận", "báo cáo và chặn").
- [x] **Step 4: Commit** — `git commit -am "feat(web): add match room, attendance, reviews, reporting and blocking"`

**Lệch so với kế hoạch (2026-12-08):**
- Backend thêm hai thứ nhỏ (người dùng chọn):
  - `GET /matches/{id}/reviews/mine` trả `ReviewEligibility`: có đánh giá được không, lý do `NOT_ATTENDED` / `NOT_COMPLETED` / `WINDOW_CLOSED`, hạn chót, và từng người chơi cùng kèo kèm cờ "đã đánh giá".
  - Công cụ `cmd/e2e-fixture complete-match`: chỉ chạy khi có `E2E_FIXTURES=1`. Nó dời kèo về 25 giờ trước rồi gọi đúng lượt hoàn tất của API, và thử lại khi một lượt khác đang khóa kèo (`SKIP LOCKED`). CI build công cụ này một lần (`E2E_FIXTURE_BIN`).
  - OpenAPI, `schema.d.ts` và README cập nhật theo.
- Điểm danh mở theo cửa sổ của API, từ 30 phút trước giờ bắt đầu đến 24 giờ sau giờ kết thúc, không phải "sau giờ bắt đầu" như kế hoạch. Host không điểm danh chính mình: hàng của Host không có trong danh sách.
- "Hồ sơ Host cập nhật" của kế hoạch không đúng với backend:
  - điểm Host và chất lượng kèo được lưu nhưng không hiện ở đâu;
  - nhận xét trình độ chỉ đổi độ tin cậy trình độ, một chỉ số ẩn.
  - Thứ thật sự đổi: người được ghi có mặt có thêm 1 ở mục "Đã chơi" và độ tin cậy tăng; người vắng thì độ tin cậy giảm. TC6 kiểm tra đúng điều đó.
  - Trang đánh giá nói hai câu về kèo "không hiện công khai".
- Kháng nghị (`POST /moderation/cases/{id}/appeal`) để sang F10: chưa có API liệt kê case của tôi, cũng chưa có thông báo quyết định (người dùng chọn).
- Chặn chỉ làm hai việc: hai người không tham gia được kèo của nhau, và kèo của người bị chặn rời khỏi "Gợi ý cho bạn". Danh sách `/matches` và phòng chat vẫn như cũ, và không ai nhận thông báo. Panel chặn nói đúng những điều này.
- Báo cáo: backend không thông báo cho ai, kể cả người bị báo cáo và người báo cáo. Màn hình nói vậy, không hứa giữ ẩn danh.
- Critique A (27/40, 4 lỗi P1), đã sửa:
  - F1: ô soạn tin không còn dính khi panel báo cáo đang mở (WCAG 2.4.11).
  - F2: ghi chú "chỉ đọc" nói theo trạng thái của người xem.
  - F3: điểm danh ghi tại chỗ, không chuyển trang, focus ở nguyên nút; "Mời ra" ẩn khi đang điểm danh (F12).
  - F4: trang đánh giá hiện mức người chơi tự ghi trên hồ sơ.
  - Các lỗi P2/P3 đã sửa:
    - người chơi lên trước, "Về kèo" xuống sau (F5);
    - câu hướng dẫn khi chỉ có một người (F6);
    - dải "Đánh giá kèo" theo eligibility, có hạn chót (F8, F9);
    - tên người gửi dẫn tới hồ sơ (F11);
    - câu chữ ở panel chặn, panel báo cáo và ghi chú điểm danh (F13, F14, F20);
    - phím tắt chỉ hiện với chuột hoặc bàn phím (F16);
    - lề tin nhắn của mình ở mọi bề rộng (F18);
    - "Vắng" khi được chọn tô màu ink (F21);
    - quy tắc đặt trên nút gửi (F22);
    - biểu tượng lỗi (F23);
    - "Điều bạn thấy" (F24);
    - viết hoa ngày (F25);
    - không dùng biểu tượng ngôi sao (F26);
    - `PageTitle` (F27).
  - Để lại:
    - F7: thang 5 mức vẫn là ô xếp dọc;
    - F10: nút "Báo cáo" vẫn nằm dưới từng tin;
    - F15: lý do báo cáo vẫn dùng chung cho mọi đối tượng;
    - F17: chưa có nút "Có n tin mới";
    - F19: dòng "Điểm danh mở lúc" vẫn lặp ở từng hàng, vì TC7 đọc nó;
    - câu hỏi "điểm danh nhanh cho cả kèo".
- Critique B (detector 0, axe 0), đã sửa: ô soạn tin che panel báo cáo (trùng F1) và lỗi thiếu biểu tượng. Chưa sửa: nút `sm` cao 40px, giữ theo hệ nút hiện có như F8.
- Ngoài phạm vi F9 nhưng chặn TC13: chuông thông báo có `aria-label` không chứa chữ đang hiện (WCAG 2.5.3). Giờ tên lấy từ chữ: "Thông báo, 1 chưa đọc".
- TDD: spec viết trước, lần chạy đầu sau khi dựng màn hình, như F7 và F8. Lần đầu 12/13 qua; TC13 vướng chuông thông báo. Kết quả cuối: trust.spec 13/13 (chạy lặp 3 lần), toàn bộ E2E 119/119, vitest lib/trust 17/17.

---

### Task F10: Admin

**Routes:** `/admin/organizers`, `/admin/moderation`, `/admin/moderation/[caseId]`, `/admin/venues`, `/admin/venues/new`, `/admin/venues/[venueId]`, `/admin/accounts/[accountId]`, `/admin/metrics`.

**Interfaces:**
- Consumes: `GET /admin/organizer-applications`, `POST …/{applicationID}/review`, `POST /admin/organizers/{accountID}/revoke`, `POST /admin/accounts/{accountID}/state`, `GET /admin/moderation/cases`, `GET …/{caseID}`, `POST …/{caseID}/assign|decide`, `POST /admin/attendance/{participationID}/corrections`, `POST /admin/reviews/{reviewID}/corrections`, `GET /admin/venues`, `POST /venues`, `PUT /venues/{venueID}`, `POST /venues/{venueID}/publish|hide`, `PUT /venues/{venueID}/managers/{managerID}`, `GET /admin/metrics/attendance`, `GET /admin/metrics/funnel`.

**Quy tắc màn hình:**
- Ưu tiên desktop, vẫn dùng được ở 768px. Bảng hàng đợi có lọc theo trạng thái và phân trang cursor.
- Mọi hành động thay đổi quyền, trạng thái tài khoản hay quyết định xử lý đều bắt buộc nhập lý do và có bước xác nhận.
- Chi tiết case hiển thị dòng thời gian audit.
- Số liệu hiển thị dạng bảng và số; chưa cần biểu đồ.

- [x] **Step 1: Viết `e2e/admin.spec.ts` (fail)** — tài khoản thường vào `/admin/organizers` nhận 404; Admin duyệt một đơn → người nộp tạo được kèo; khóa một tài khoản → tài khoản đó bị đăng xuất ở request kế tiếp; nhận xử lý rồi quyết định một case → audit có hai dòng; tạo sân nháp → đăng → sân xuất hiện ở `/venues`; trang số liệu tải được.
- [x] **Step 2–3: Design Loop** (luồng: "duyệt người tổ chức", "xử lý báo cáo vi phạm", "quản lý sân").
- [x] **Step 4: Commit** — `git commit -am "feat(web): add admin console"`

**Lệch so với kế hoạch (2026-12-08):**
- Backend thêm những thứ sau (người dùng chọn):
  - `GET /admin/accounts/{id}` (`AdminAccount`: email, trạng thái, quyền, đơn tổ chức) và `GET /admin/venues/{id}` (`AdminVenue`: sân kèm người quản lý).
  - Xem trước nội dung bị báo cáo: `ModerationCaseDetail.subject` (tin nhắn, kèo, người chơi, đánh giá, điểm danh, thanh toán), mỗi module tự đọc dữ liệu của mình.
  - Kháng nghị chuyển từ F9 sang đây. `GET /me/moderation/cases` liệt kê báo cáo của tôi. Người bị báo cáo chỉ thấy case sau khi Admin quyết định, và không thấy người báo cáo hay nội dung họ viết. Phản hồi của `POST …/appeal` giờ là `MyModerationCase` vì bản đầy đủ làm lộ người báo cáo. Thông báo `MODERATION_DECIDED` gửi cho cả hai bên và mở `/reports`.
  - OpenAPI, `schema.d.ts` và integration test cập nhật theo.
- Thêm `/admin` (tổng quan) và `/reports` ("Báo cáo của tôi", có link từ Cài đặt), ngoài danh sách route của kế hoạch.
- Khóa tài khoản: request kế tiếp của phiên đó nhận 401. Layout đưa người dùng qua `/api/session/ended`; route này hỏi lại `/me` và chỉ hủy phiên khi API từ chối, rồi về `/login?ended=1` ("Phiên đăng nhập đã kết thúc").
- Quyền vào từng mục theo quyền GLOBAL mà API kiểm tra:
  - duyệt đơn: `identity.organizer.review`;
  - báo cáo vi phạm, số liệu và trang tài khoản: `identity.account.manage`;
  - sân: `venues.manage.global`.
  - Vì vậy Admin chỉ có quyền duyệt đơn thì không mở được trang tài khoản.
  - Người quản lý sân được giao riêng chưa có màn hình.
- Chưa có màn hình giao người quản lý sân (`PUT /venues/{id}/managers/{managerID}`): API không ghi lý do, còn console đòi lý do cho mọi thay đổi quyền. Trang sân nói rõ việc này vẫn làm qua API.
- "Hạn chế" (RESTRICTED) chỉ chặn gửi đơn tổ chức kèo. Duyệt đơn và đổi trạng thái không gửi thông báo cho ai. Các panel nói đúng như vậy.
- Case không có dữ liệu cần sửa (tin nhắn, kèo, người chơi, thanh toán) đóng ngay khi ghi quyết định. Nếu để mở, nó sẽ kẹt mãi ở "Đã quyết định". Case điểm danh/đánh giá có thể để mở, và lần sửa dữ liệu sẽ đóng nó.
- "Đăng sân" chỉ hiện khi sân đủ địa chỉ, khu vực, tọa độ và giờ mở cửa; khi thiếu, trang nêu tên các mục còn thiếu. TC14 kiểm tra điều đó thay cho lỗi 400 trần của API.
- Critique A (28/40, 2 lỗi P1), đã sửa:
  - F1: case kẹt ở "Đã quyết định" (xem trên).
  - F2: cột trạng thái bị khuất ở 768px. Liên hệ chuyển xuống dưới tên, cột trạng thái đứng trước lý do.
  - Các lỗi P2/P3 đã sửa:
    - dòng "Về: <người bị báo cáo>" ở hàng đợi báo cáo (F3);
    - cảnh báo khi chọn "Khóa" (F4);
    - gợi ý lý do không còn hứa điều console chưa có (F5);
    - trạng thái thanh toán bằng chữ (F7);
    - câu chữ sau quyết định (F8);
    - ẩn "Đăng sân" khi thiếu thông tin (F9);
    - "Tất cả" luôn đứng cuối (F16);
    - một tên "Đơn tổ chức kèo" (F17);
    - link tổng quan có gạch chân (F18);
    - căn giữa số đếm, tiêu đề cột ẩn có tên (F19);
    - tỉ lệ điểm danh (F20);
    - "Phiên bản cách tính" (F21);
    - tiêu đề bảng số liệu không xuống dòng (F22);
    - "Ghi quyết định" màu court (F23);
    - khoảng cách legend và gợi ý tọa độ cho máy tính (F25, F26);
    - phím Esc đóng panel (F28);
    - tiêu đề panel là h3 (F29);
    - vùng cuộn của bảng nhận focus (F30);
    - bỏ eyebrow trên thẻ báo cáo, in hạn kháng nghị trên thẻ (F31, F14);
    - tiêu đề "Hiển thị với người chơi" (F32);
    - ghi chú về người quản lý sân (F35);
    - email xuống dòng sau "@" (F33).
  - Để lại, kèm backlog:
    - F6: chưa có đường quay về case từ trang tài khoản;
    - F10: chưa có "Bạn đang xử lý" và "báo cáo tiếp theo";
    - F11: chưa tìm được tài khoản hay sân theo tên;
    - F12: trang tài khoản chưa có tóm tắt người chơi;
    - F13: thẻ báo cáo chưa nói báo cáo về ai, vì API chưa trả;
    - F15: người bị khóa chưa được báo lý do;
    - F24: xem trước case người chơi chỉ có tên;
    - F27: ô giá chưa nhắc lại số tiền;
    - F34: chưa có lý do soạn sẵn.
- Critique B (detector 0), đã sửa:
  - B2: panel đổi trạng thái còn mở sau khi đổi. Giờ có `key` theo trạng thái; TC5 kiểm tra điều đó.
  - B1: bỏ `aria-expanded`/`aria-controls` sai.
  - B3: tiêu đề panel là h3.
  - B4/B5: liên hệ và "Về: …" gắn vào link bằng `aria-describedby`.
  - B6: tiêu đề cột ẩn có tên.
  - B7: `aria-describedby` không còn trỏ tới gợi ý đã ẩn khi có lỗi (sửa ở `components/form/fields.tsx`, áp dụng cho mọi form).
  - B9: `AppealPanel` thành Server Component.
  - B10: bỏ `aria-label` trên `dl`.
  - Để lại B8: form sân chỉ focus vào ô sai đầu tiên.
- TDD: spec viết trước, lần chạy đầu sau khi dựng màn hình, như F7–F9. Kết quả cuối: admin.spec 17/17, vitest 232/232, Go unit và integration qua hết.

---

### Task F10b: "Sân đang chơi" (thêm trước F11, người dùng yêu cầu 2026-12-08)

**Spec:** `docs/superpowers/specs/2026-12-08-san-dang-choi.md` (đã duyệt, gồm #1–#10), hình mẫu `2026-12-08-san-dang-choi-concepts.html`. PRD E03 và mục 10, D-26 (huy hiệu), D-27 (hình đại diện vẽ sẵn).

**Interfaces:**
- Backend (mới):
  - `avatarUrl` chỉ nhận mã `preset:*` trong danh sách D-27; `PublicPlayer.avatar`.
  - `GET /me/badges` (bốn huy hiệu, đạt hay chưa, tiến độ, ngày đạt) và `GET /players/{accountID}/badges` (chỉ huy hiệu đã đạt; rỗng khi chủ hồ sơ chưa bật).
  - `badgesPublic` trong hồ sơ của tôi và trong request cập nhật.
- Web: `components/players/level-insignia.tsx`, `components/app/mascot.tsx`, `components/players/avatar-presets.tsx`, `components/players/badges.tsx`; sửa `player-summary.tsx`, `match-card.tsx`, `match-facts.tsx`, `profile/page.tsx`, `players/[id]`, `profile-edit-form.tsx`, `join-panel.tsx`, `transfer-confirmation.tsx`, các trang trống (Hoạt động, Thanh toán, Hoàn tiền, Thông báo).

**Quy tắc màn hình (từ spec):**
- Mọi hình là `aria-hidden`; chữ mang nghĩa và giữ nguyên câu chữ hiện có, để E2E không vỡ.
- Không có màu theo bậc trình độ.
- Tách chỉ có ba khoảnh khắc (chào, ăn điểm, chờ), tối đa 96px; không xuất hiện ở lỗi, hủy, từ chối, danh sách hay form.
- Mỗi màn tối đa một chuyển động có chủ đích. "Ăn điểm" chỉ hiện khi server đã xác nhận; khi giảm chuyển động thì đứng yên.
- Huy hiệu: không bảng xếp hạng hay so sánh; huy hiệu chưa đạt dùng viền chấm và chữ "Chưa có"; người khác chỉ thấy khi chủ hồ sơ bật.

- [x] **Step 1: Backend** (#8, #10), có unit, integration và OpenAPI.
- [x] **Step 2: Viết `e2e/spirit.spec.ts` (fail):**
  - chọn hình đại diện vẽ sẵn và người khác thấy cùng hình;
  - phù hiệu trình độ nằm cạnh chữ trình độ trên thẻ kèo và hồ sơ;
  - Hoạt động trống có lời chào;
  - "Bạn đã tham gia" là khoảnh khắc ăn điểm;
  - hồ sơ của tôi có bốn huy hiệu kèm tiến độ;
  - bật hiện huy hiệu thì hồ sơ công khai hiện huy hiệu đã đạt, tắt thì không;
  - 360px không cuộn ngang, axe không có lỗi nghiêm trọng.
- [x] **Step 3: Thành phần và màn hình** #1–#9, rồi #10.
- [x] **Step 4: Design Loop.**
- [x] **Step 5: Commit:** `feat(api): add avatar presets and play badges`, `feat(web): bring the court into the signed-in app`.

**Lệch so với kế hoạch (2026-12-08):**
- Tên file: hình đại diện ở `components/players/avatar-art.tsx` (không phải `avatar-presets.tsx`), danh mục mã ở `lib/players/avatars.ts`; tên và tiến độ huy hiệu ở `lib/players/badges.ts`. Thêm `components/app/mascot-panel.tsx` (khung trang trống có Tách) và `components/players/showcase-fields.tsx` (nhóm "Trên hồ sơ công khai" trong Sửa hồ sơ).
- **Tách không ăn mừng khi Host ghi nhận tiền** (Rule 7). Spec tự mâu thuẫn: mục #3 có "Host xác nhận đã nhận tiền", còn luật 2 nói Tách không đứng cạnh số tiền; critique A xếp P1 vì câu "Đã ghi nhận 30.000 ₫" có cả trường hợp nhận thiếu. Chọn luật chặt hơn: chỉ ăn mừng khi vào kèo, đăng kèo và nhận người. `transfer-confirmation.tsx` không đổi.
- Tư thế "chờ" chỉ hiện khi bước tiếp theo là của Host và câu bên cạnh không có số tiền: yêu cầu đang chờ duyệt ở kèo miễn phí, và chỗ giữ đã báo chuyển cọc. Kèo có phí đang chờ duyệt (câu có số tiền cọc) và chỗ giữ chưa báo chuyển (việc của người chơi) không có Tách.
- Ghế trong huy hiệu chỗ chỉ vẽ khi kèo có tối đa 12 chỗ; lớn hơn thì chỉ có chữ.
- Trên thẻ kèo, dòng thể thức và trình độ xuống dòng thay vì cắt chữ, thước chảy theo chữ (critique A, P1: thước cố định làm cắt chữ ở 32/63 cặp tại 360px).
- Hình "Bảng điểm" bỏ tỉ số "2 1" để không bị đọc như dữ kiện cạnh bảng "Đã chơi".
- Backend (D-26): có mặt chỉ được tính khi kèo đã kết thúc và không bị hủy; ngày đạt là `end_at` của kèo đủ điều kiện, kể cả "Host giữ kèo". Host không chơi thì không có lượt tham gia nên không tính là bạn chơi của ai. `badgesPublic` bỏ trống hoặc null thì giữ nguyên giá trị (ngoại lệ duy nhất của PUT toàn phần; Sửa hồ sơ luôn gửi trường này). E2E TC9/TC10 dùng `completeMatch`.
- Design Loop: critique A 29/40, 0 P0, 3 P1 (cắt chữ trình độ, ăn mừng cạnh tiền, DESIGN.md chưa cập nhật lúc đọc) đã sửa. Critique B: detector 0 vấn đề, 0 P0/P1; đã sửa P2 vạch sân đè tên dài và Tách chờ cạnh số tiền cọc. P2/P3 còn lại ghi ở Serena `backlog/web-san-dang-choi-followups`.

---

### Task F11: PWA, analytics, cổng chất lượng và E2E trên CI

**Files:**
- Modify: `app/manifest.ts`, `app/layout.tsx`, `.github/workflows/ci.yml`, `README.md`
- Create: icon PWA, `lib/analytics.ts`, `e2e/journey.spec.ts`

**Interfaces:**
- Consumes: `POST /analytics/events`.
- Produces: `track(event: AnalyticsEvent): void` gửi qua Server Action; tên sự kiện lấy từ schema OpenAPI, không tự đặt.

- [x] **Step 1: Viết `e2e/journey.spec.ts` (fail)** — một kịch bản xuyên suốt hai người dùng: Host tạo kèo có phí → người chơi tìm thấy, tham gia, báo chuyển khoản → Host xác nhận → sau giờ chơi Host điểm danh → người chơi đánh giá → kèo tương tự của Host xuất hiện trong gợi ý của người chơi.
- [x] **Step 2: PWA** — manifest đủ `name`, `short_name`, `theme_color` theo token, icon 192/512 và maskable; cài được trên Android Chrome. Không cache dữ liệu đã đăng nhập bằng service worker.
- [x] **Step 3: Gắn sự kiện funnel** tại các điểm: xem danh sách, xem chi tiết, bấm tham gia, tham gia thành công, đánh giá.
- [x] **Step 4: Rà toàn bộ** — `/impeccable audit` cho từng nhóm route, không còn P0/P1; `npx impeccable detect app` sạch; Lighthouse mobile cho `/`, `/matches`, `/matches/[matchId]`: Performance ≥ 85, Accessibility ≥ 95.
- [x] **Step 5: CI** — job `e2e`: `docker compose -f infra/compose.yaml up -d --wait`, chạy migrate và API (với `TRUSTED_PROXY_CIDRS=127.0.0.0/8` và `EMAIL_DELIVERY=smtp`, `SMTP_HOST=localhost`, `SMTP_PORT=1025` để email vào Mailpit), `npm run build && npm run e2e`; lưu báo cáo Playwright làm artifact.
- [x] **Step 6: Commit** — `git commit -am "feat(web): add PWA metadata, funnel analytics and end-to-end CI gate"`

**Lệch so với kế hoạch (2026-12-09):**
- Sự kiện xem (`SearchSubmitted`, `MatchDetailViewed`) đi qua route handler `POST /api/bff/analytics`, không qua Server Action: trong Next 16, Server Action đặt cookie làm trang hiện tại render lại. `JoinStarted` được ghi trong Server Action tham gia (vốn đã render lại), dùng Idempotency-Key của lượt tham gia làm `clientEventId` để thử lại chỉ đếm một lần. File: `lib/analytics/events.ts`, `lib/analytics/track.ts`, `components/analytics/track-view.tsx` (thay cho `lib/analytics.ts`); `track()` trả `Promise<boolean>`.
- API chỉ nhận ba loại sự kiện từ client. "Tham gia thành công" (`JoinConfirmed`) và "đánh giá" (`ReviewSubmitted`) do backend tự ghi (GL-07 BR01), web không gửi. Khách và Host xem kèo của chính mình không được tính.
- Phiên tìm kiếm (D-24): cookie httpOnly `bh_search`, hết hạn sau 30 phút không hoạt động, tách khỏi iron-session. Xem chi tiết khi không có phiên dùng id riêng và không mở phiên.
- `start_url` là `/matches`. Không có service worker. Thêm `apple-icon.png` và `icon.svg`.
- Journey: kèo đầu tạo qua API (kèo bắt đầu sau 20 phút để điểm danh được; form không cho tạo kèo sát giờ); kèo thứ hai Host tạo qua form và kèo đó phải đứng đầu gợi ý với "Cùng khu vực". Thêm TC2 kiểm tra manifest, icon và không có service worker.
- CI: job `e2e` đã có từ trước (dùng `services` thay cho compose `--wait`); F11 chỉ đổi để báo cáo Playwright luôn được lưu (`if: !cancelled()`).
- Sửa kèm: `ApplyRetention` lỗi kiểu (`$1-interval` bị suy ra là interval) nên không xóa gì; ép `$1::timestamptz`, có test tích hợp.
- Rà soát: audit Public 15/20 (0 P0/P1), Player 16/20 (1 P1 đã sửa: ô soạn tin che focus khi màn thấp), Host/Admin 16/20 (1 P1 đã sửa: vòng focus của chip đang chọn). P2/P3 còn lại ở Serena `backlog/web-design-system-followups`. Detector: mã nguồn sạch; URL chỉ còn gợi ý `repeating-stripes-gradient` ở dải lưới trên `/`, `/login`, `/register`, do DESIGN.md quy định nên giữ.
- Lighthouse 12 mobile (máy local, giả lập throttling, một lần chạy): `/` 88/100, `/matches` 90/100, chi tiết kèo 89/100 (Performance/Accessibility).
- E2E local: 147/150 với 5 worker. Ba bài còn lỗi (discovery TC8, journey TC1, admin TC3) do dữ liệu E2E tích tụ trong DB local (1285 kèo mở > cửa sổ 1000 ứng viên gợi ý; 54 đơn chờ đẩy dòng mới khỏi trang đầu), DB mới trên CI không gặp. Giới hạn cửa sổ ứng viên ghi ở `backlog/backend-pilot-hardening-followups`.

---

## Khoảng trống đã biết (không giải quyết trong plan này)

- **Tìm kiếm bằng ngôn ngữ tự nhiên (AI)**: backend chưa có endpoint; bộ lọc có cấu trúc là giao diện tìm kiếm duy nhất.
- **Upload ảnh** (avatar, bằng chứng chuyển khoản, bằng chứng báo cáo): object storage chưa được chọn.
- **Bản đồ và khoảng cách thực**: nhà cung cấp chưa chọn; gợi ý chỉ so khu vực.
- **Realtime**: phòng chat và thông báo dùng polling.
- **Danh sách nghĩa vụ thanh toán của tôi**: chưa có endpoint riêng; `/payments` ghép từ hoạt động sắp tới.

## Quyết định cần bạn xác nhận trước khi thực thi

1. **BFF + iron-session** (ADR-021) thay vì trình duyệt gọi API trực tiếp qua CORS.
2. **Phân vai hai skill**: taste chỉ cho landing và hướng thị giác ban đầu; impeccable cho mọi màn hình sản phẩm.
3. **Chỉ giao diện sáng** và **icon lucide** cho pilot.
4. **Nâng Node local lên 22** và commit file skill vào repo.
