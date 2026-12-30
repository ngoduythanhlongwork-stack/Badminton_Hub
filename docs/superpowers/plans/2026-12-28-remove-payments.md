# Remove Payments, Add Host Contact — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Badminton Hub không còn dính vào tiền giữa người chơi và Host; người chơi gửi yêu cầu, thấy liên hệ của Host, hai bên tự trao đổi và Host duyệt để chốt suất.

**Architecture:** Module `matches` giữ thêm một chuỗi liên hệ cho mỗi kèo và là nơi duy nhất quyết định ai được đọc. Web ngừng dùng thanh toán trước, backend gỡ sau, nên bản sau mỗi lần merge đều chạy được. Migration vẫn forward-only.

**Tech Stack:** Go 1.26 + pgx, PostgreSQL 17, Next.js 16, React 19, Vitest, Playwright.

**Spec:** [D-33](../../specs/DECISIONS.md), [MATCHES](../../specs/MATCHES.md) (MA-BR03, 05, 06, 10–12; MA-AC03, 08, 10–14), [PRD E11](../../PRD.md), [ADR-025](../../ARCHITECTURE_DECISIONS.md).

## Global Constraints

- Liên hệ: chuỗi đã trim, một dòng (không ký tự điều khiển), 1–200 ký tự (đếm rune). Bắt buộc khi tạo, sửa nháp và công bố.
- Liên hệ không được xuất hiện trong: danh sách kèo, gợi ý, danh sách hoạt động, event outbox, thông báo, log, analytics, thông báo lỗi.
- Phí: số nguyên VND, `>= 0`, chỉ để hiển thị. Nơi hiện phí trước khi tham gia có đúng câu: "Trả trực tiếp cho Host. Badminton Hub không giữ hay xác nhận tiền."
- Không sửa file migration đã có. Version cao nhất hiện tại là 19; kế hoạch dùng 20 (matches), 21 (matches), 22 (moderation), 23 (payments).
- Module không đọc schema của module khác (`internal/architecture` phải xanh). Không thêm dependency.
- Copy tiếng Việt, identifier tiếng Anh. Mã lỗi API `snake_case`.
- `docs/api/openapi.json` sửa cùng commit với route; sau đó `npm run api:types` trong `src/web`.
- Chạy E2E trên database riêng, không phải database local đang có 62 sân thật (runbook, mục "Pilot venue list").
- Màn hình web đi qua `impeccable` (`critique`/`audit` trước khi mở PR), token theo `DESIGN.md`.

## Review Focus

- Người bị từ chối, bị loại hoặc tự rút mở lại trang kèo: không còn thấy liên hệ (Task 1).
- Người gửi yêu cầu, rút, rồi gửi lại nhiều kèo để gom số: bị chặn ở yêu cầu thứ 21 trong 24 giờ, kể cả khi hai yêu cầu gửi cùng lúc (Task 2).
- Host gõ sai số sau khi công bố: sửa được liên hệ mà không phải hủy kèo (Task 1, 3).
- Liên hệ không phải số điện thoại ("Zalo: Long cầu lông") hoặc chứa HTML: hiện nguyên văn dạng chữ, không có nút gọi (Task 3).
- Host duyệt người thứ hai khi chỉ còn một suất, kèo có phí: từ chối vì hết suất, không có trạng thái treo (Task 7).

## Thứ tự

| PR | Nhánh | Task | Sau khi merge |
| --- | --- | --- | --- |
| 1 | `docs/remove-payments-decision` | D-33, spec, kế hoạch này | Chỉ tài liệu |
| 2 | `matches/host-contact` | 1–5 | Web không còn màn hình tiền; API cũ còn nhưng không ai gọi |
| 3 | `backend/remove-payments` | 6–9 | Không còn code hay bảng thanh toán |

Không mở cho người dùng thật giữa PR 2 và PR 3.

---

### Task 1: Liên hệ Host và quyền đọc (backend)

**Files:**
- Create: `src/backend/internal/modules/matches/migrations/0020_host_contact.sql`, `src/backend/internal/modules/matches/contact.go`, `contact_integration_test.go`
- Modify: `matches/{matches,postgres,migrations}.go`, `internal/httpapi/{r1,r2}.go`, `cmd/api/r1.go`, `cmd/migrate/main_test.go` (19 → 20), `docs/api/openapi.json`

**Interfaces:**
- Produces: `Draft.HostContact string`; `func (s Service) HostContact(ctx context.Context, viewerID, matchID string) (string, error)` (trả `""` khi không được xem); `func (s Service) PurgeHostContacts(ctx context.Context) (int, error)`; `UpdatePublished(ctx, host, matchID, key, description string, capacity int, contact *string)` (`nil` = giữ nguyên).
- API: `MatchDraftRequest.hostContact` (bắt buộc), PATCH `/matches/{id}` nhận `hostContact` tùy chọn, `Match.hostContact` tùy chọn và chỉ có ở phản hồi một kèo.

- [x] **Step 1: Viết test thất bại** `TestHostContactIsReadableOnlyAsMABR12Allows` (integration, bảng trường hợp):

| Người xem | Kết quả |
| --- | --- |
| Khách (`""`), người chưa gửi yêu cầu | `""` |
| Host | liên hệ |
| REQUESTED trước giờ chơi / sau giờ bắt đầu | liên hệ / `""` |
| JOINED, CHECKED_IN, COMPLETED, NO_SHOW, UNKNOWN đến end+7 ngày / sau đó | liên hệ / `""` |
| REJECTED, REMOVED, tự rút | `""` |
| Tự rút, sau đó Host hủy kèo | `""` |
| REQUESTED hoặc JOINED khi Host hủy kèo | liên hệ đến end+7 ngày |
| Bị từ chối rồi gửi yêu cầu mới | liên hệ (tính theo lượt mới nhất) |

- [x] **Step 2:** Test đơn vị `TestDraftNeedsAOneLineContact`: `""`, `"   "`, 201 ký tự, `"a\nb"` → `ErrInvalid`; `"0901 234 567 (Zalo)"` hợp lệ. Test `TestPurgeHostContactsAfter30Days`: end+29 ngày giữ, end+31 ngày thành `''`.
- [x] **Step 3:** Test HTTP `TestMatchListsNeverCarryTheHostContact`: tạo kèo với liên hệ `"0901234567"`, gọi `GET /matches`, `/recommendations/matches`, `/me/activity` và đọc bảng outbox; không chuỗi nào chứa `0901234567`.
- [x] **Step 4:** Chạy `go test -tags=integration ./internal/modules/matches ./cmd/api -count=1`. Mong đợi: FAIL (chưa biên dịch được).
- [x] **Step 5: Migration 20:** `ALTER TABLE matches.matches ADD COLUMN host_contact text NOT NULL DEFAULT '' CHECK (char_length(host_contact) <= 200);`
- [x] **Step 6: Cài đặt.** Không thêm `host_contact` vào `matchColumns` hay struct `Match`: chỉ `HostContact` đọc cột này, nên không phản hồi nào vô tình mang nó. "Host hủy kèo" nhận ra bằng `m.status='CANCELLED' AND p.status='CANCELLED' AND p.updated_at=m.cancelled_at` (`CancelMatch` ghi cùng một thời điểm). `Publish` từ chối kèo có liên hệ rỗng (nháp cũ). Fingerprint của `UpdatePublished` gồm cả liên hệ. `matchDetail` và các phản hồi cho Host gọi `HostContact` rồi mới thêm `hostContact`. Thêm `PurgeHostContacts` vào `maintenance`.
- [x] **Step 7:** Sửa mọi draft trong test và `cmd/e2e-fixture` để có liên hệ. Chạy lại Step 4 và `go test ./...`. Mong đợi: PASS.
- [x] **Step 8: Commit** `feat(matches): store a host contact and show it only after a request`

### Task 2: Giới hạn yêu cầu và báo cho Host (backend)

Hiện Host **không** nhận thông báo khi có yêu cầu mới dù PRD E12 đòi; luồng mới phụ thuộc vào việc Host biết.

**Files:** Modify `matches/{matches,postgres}.go`, `notifications/handlers.go`, `cmd/api/r1.go`, `internal/httpapi/r1.go`; tests cạnh từng file.

**Interfaces:**
- Produces: `matches.ErrTooManyRequests` → HTTP 429 `rate_limited`; topic outbox `matches.requested` với `{eventId, recipientId (Host), matchId, participationId, occurredAt}`; `func (s *Service) RequestedHandler() outbox.Handler`.

- [x] **Step 1: Test thất bại** `TestJoinStopsAt20RequestsIn24Hours`: 20 lượt (cả instant lẫn request, kể cả đã rút) → lượt 21 trả `ErrTooManyRequests`; lượt cũ hơn 24 giờ không tính; gửi lại cùng idempotency key vẫn trả kết quả cũ. Thêm ca đồng thời: đang có 19, hai goroutine gửi cùng lúc → đúng một thành công.
- [x] **Step 2: Test thất bại** `TestHostHearsAboutANewRequest`: request → một thông báo cho Host, kind `JOIN_REQUESTED`, tiêu đề "Có người xin vào kèo", nội dung "Xem hồ sơ và duyệt trong Quản lý kèo. Người này chưa có suất.", đường dẫn `/matches/{id}/manage`; phát lại event không tạo thông báo thứ hai; kèo vào ngay không tạo thông báo này.
- [x] **Step 3: Cài đặt.** Trong `Join`, lấy `pg_advisory_xact_lock(hashtextextended(player,0))` (khóa `reserve` đang dùng) trước khi đếm. Giữ thứ tự khóa hiện có: khóa kèo trước, khóa người chơi sau.
- [x] **Step 4:** `go test -tags=integration ./internal/modules/matches ./internal/modules/notifications ./cmd/api -count=1` → PASS.
- [x] **Step 5: Commit** `feat(matches): tell the host about requests and cap them per day`

### Task 3: Form tạo kèo và khung tham gia (web)

**Files:**
- Create: `src/web/lib/matches/contact.ts`, `contact.test.ts`, `src/web/components/matches/host-contact.tsx`
- Modify: `lib/matches/authoring.ts`, `components/host/match-form.tsx`, `components/matches/{join-panel,match-facts}.tsx`, `app/(app)/matches/[matchId]/{page,edit/page,manage/page}.tsx`, `lib/api/schema.d.ts` (sinh lại)
- Move: `components/payments/copy-account.tsx` → `components/ui/copy-text.tsx` (`CopyText({ value, label })`)

**Interfaces:**
- Consumes: `Match.hostContact` (Task 1).
- Produces: `phoneIn(contact: string): string | null`; `HOST_CONTACT_MAX = 200`; `<HostContact contact={string} />`.

- [x] **Step 1: Test thất bại** cho `phoneIn`: `"0901 234 567 (Zalo)"` → `"0901234567"`; `"+84 901.234.567"` → `"+84901234567"`; `"Zalo: Long cầu lông"` → `null`; `"Sân 12, 19:00"` → `null`.
- [x] **Step 2: Test thất bại** cho `readDraft`: thiếu liên hệ → `errors.hostContact` = "Ghi số điện thoại hoặc Zalo để người chơi liên hệ với bạn."; kèo có phí không đòi tài khoản nhận tiền; request luôn có `depositMinor: 0` và không có `paymentRecipient`/`paymentInstructions` (Task 7 bỏ hẳn trường này).
- [x] **Step 3: Form.** Bỏ ba trường cọc, tài khoản, hướng dẫn. Thêm "Liên hệ của bạn", gợi ý "Chỉ người đã gửi yêu cầu vào kèo này thấy." `joinMode` mặc định `APPROVAL_REQUIRED`, đặt lên đầu danh sách. Form sửa kèo đã công bố có thêm trường liên hệ.
- [x] **Step 4: Khung tham gia.** Trước khi gửi: phí, câu bắt buộc về tiền (nếu có phí), và "Gửi yêu cầu xong, bạn sẽ thấy liên hệ của Host để hẹn và chốt chỗ." Ở `requested`, `joined` và `cancelled_match` có `hostContact`: khối "Liên hệ Host" gồm nguyên văn chuỗi (text node), nút "Gọi" (`tel:`) khi `phoneIn` khác `null`, nút "Sao chép". Ở `requested` thêm "Bạn chưa có chỗ cho tới khi Host duyệt." Bỏ `awaiting_payment`, `JoinedMoney`, `FeeTerms`, `HoldOutcome` và mọi chữ hoàn tiền trong hộp hủy; giữ cảnh báo hủy sát giờ ảnh hưởng độ tin cậy.
- [x] **Step 5:** `npm run lint && npm run typecheck && npm run test` → PASS.
- [x] **Step 6: Commit** `feat(web): show the host's contact after a join request`

### Task 4: Gỡ màn hình tiền (web)

**Files:**
- Delete: `app/(app)/payments/`, `app/(app)/refunds/`, `app/(app)/participations/`, `components/payments/`, `lib/payments/`, `e2e/paid.spec.ts`, `e2e/pages/PaymentPages.ts`
- Modify: `app/(app)/activity/page.tsx` (bỏ hai link), `matches/[matchId]/{page,manage/page,review/page,room/page}.tsx`, `lib/participations/join-state.ts`, `components/activity/activity-status.tsx`, `lib/matches/authoring.ts`, `app/(marketing)/page.tsx`, `components/landing/demo-matches.ts`, `app/manifest.ts`, `proxy.test.ts`, `lib/actions/idempotency*`, `lib/api/errors.ts`, `e2e/support/seed.ts`, `e2e/{join,journey,host,spirit,trust,landing}.spec.ts`, `docs/qa-automation-coverage.md`, `DESIGN.md` (mục F8 và Join panel)

**Interfaces:** `atTime(instant, timeZone, now)` chuyển từ `lib/payments/payments.ts` sang `lib/format/datetime.ts`, kèm test của nó.

- [x] **Step 1: E2E** (`join.spec.ts`), tiêu đề giữ quy ước `TCn — Tag: …`:
  - Positive: gửi yêu cầu vào kèo có phí → thấy "Đang chờ Host duyệt", liên hệ và câu về tiền; Host duyệt → "Bạn đã tham gia", liên hệ vẫn còn.
  - Negative: khách và người chưa gửi yêu cầu không thấy liên hệ, kể cả trong HTML trang trả về (`page.content()`).
  - Negative: bị từ chối → liên hệ biến mất.
  - Boundary: 360px không cuộn ngang với liên hệ 200 ký tự không dấu cách; axe không có lỗi serious/critical.
- [x] **Step 2:** Xóa và sửa các file trên. `journey.spec.ts` TC1 đổi bước trả cọc thành gửi yêu cầu → Host duyệt.
- [x] **Step 3: Trang chủ.** Dòng "Tiền sân" → nhãn "Phí kèo", nội dung "Host ghi rõ phí mỗi người. Bạn trả trực tiếp cho Host; Badminton Hub không giữ hay xác nhận tiền." "Hủy kèo" → "Hủy sát giờ, dưới 6 tiếng, làm giảm độ tin cậy của bạn. Host hủy kèo thì bạn được báo ngay kèm lý do." Danh sách minh họa cho Host dùng trạng thái "Đã duyệt" / "Đang chờ duyệt" thay cho trạng thái tiền; bỏ các câu "theo dõi ai đã trả tiền", "Xác nhận đã nhận chuyển khoản", "đã thanh toán".
- [x] **Step 4:** Tìm còn sót: `rg -i "thanh toán|chuyển khoản|tiền cọc|hoàn tiền|/payments|/refunds" src/web/app src/web/components src/web/lib src/web/e2e -g '!schema.d.ts'`. Mong đợi: chỉ còn nhãn case `PAYMENT` trong admin (Task 6 bỏ).
- [x] **Step 5: Commit** `feat(web): remove the payment, transfer and refund screens`

### Task 5: Kiểm tra và mở PR 2

- [x] Backend: `gofmt -l ./cmd ./internal` trống, `go vet ./...`, `go test ./...`, `go test -tags=integration ./... -count=1`, `go build ./...`.
- [x] Web: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run e2e` trên database riêng.
- [x] `/impeccable critique` và `audit` cho trang kèo và form tạo kèo; sửa lỗi tìm được.
- [x] Review code theo `superpowers:requesting-code-review`, trọng tâm: đường rò rỉ liên hệ.

---

### Task 6: Gỡ module payments và API (backend)

**Files:**
- Delete: mọi file trong `internal/modules/payments/` trừ `doc.go`, `migrations.go`, `migrations/`
- Modify: `cmd/api/{r1,case_subjects}.go` và test, `internal/httpapi/{r1,r2}.go`, `notifications/handlers.go`, `moderation/moderation.go`, `matches/postgres.go` (bỏ `enqueuePaymentRequired`), `docs/api/openapi.json`; web: `lib/admin/labels.ts`, `components/admin/case-subject.tsx`, `lib/api/schema.d.ts`

- [x] **Step 1: Test thất bại** `TestPaymentRoutesAreGone`: 10 route sau trả 404: `GET participations/{id}/payment-obligations`, `GET participations/{id}/payment-ledger`, `POST payment-obligations/{id}/transfer-reports`, `POST transfer-reports/{id}/acknowledge`, `POST transfer-reports/{id}/not-found`, `GET me/transfer-reports`, `GET me/refunds`, `POST refunds/{id}/report-sent`, `POST refunds/{id}/confirm`, `POST refunds/{id}/dispute`. Và báo cáo với `subjectType=PAYMENT` trả 400.
- [x] **Step 2:** Gỡ route, handler outbox `matches.payment-required` và `payments.*`, `MarkOverdue`, `matchSettlement`, `PaymentEventHandler`, subject `PAYMENT`. Nội dung thông báo hủy: "Lượt tham gia đã được hủy. Mở kèo để xem lý do."
- [x] **Step 3:** `go test ./... && go test -tags=integration ./... -count=1`, rồi `npm run api:types && npm run typecheck` → PASS.
- [x] **Step 4: Commit** `feat(backend)!: remove the payments module and its API`

### Task 7: Gỡ cọc và giữ chỗ khỏi matches (backend)

**Files:** Modify `matches/{matches,postgres,postgres_r3,activity}.go` và test, `internal/httpapi/r1.go`, `cmd/api/r1.go`, `cmd/e2e-fixture/`, `docs/api/openapi.json`; web: `lib/matches/authoring.ts` (bỏ `depositMinor`), `lib/participations/join-state.ts`, `lib/matches/labels.ts`, `e2e/support/seed.ts`, `lib/api/schema.d.ts`

**Interfaces:** Bỏ `Hold`, `HoldStatus`, `PaymentRequiredEvent`, `ParticipationAwaitingPayment`, `ParticipationExpired`, `ErrHoldExpired`, `ErrNoHold`, `ReportTransfer`, `ApplyTransferReport`, `ConfirmPayment(At)`, `ExpireDueHolds`, `Draft/Match.{DepositMinor, PaymentRecipient, PaymentInstructions, PaymentInstructionVersion}`, `CancellationEvent.RefundOutcome`. `CancellationPolicyVersion` mới: `MVP-2026-12-D33`.

- [x] **Step 1: Test thất bại** `TestFeeDoesNotDelayJoining`: kèo phí 80.000, vào ngay → `JOINED`; cần duyệt → `REQUESTED` rồi `JOINED` (MA-AC03). `TestApprovingPastTheLastPlaceIsRefused` với kèo có phí: duyệt lượt thứ hai → `ErrFull`, lượt đó vẫn `REQUESTED` (MA-AC10).
- [x] **Step 2:** Mọi phép đếm suất và lịch chỉ còn `status IN ('JOINED','CHECKED_IN')`; bỏ mọi `JOIN matches.holds`. Giữ các test đồng thời hiện có về suất cuối và trùng lịch, đổi sang kèo không cọc; không xóa test nào không thuộc riêng hold.
- [x] **Step 3:** Chạy lại các test của Task 6 Step 3 → PASS.
- [x] **Step 4: Commit** `feat(matches)!: drop deposits and payment holds`

### Task 8: Migration dọn dữ liệu

> Khi làm, thứ tự migration đổi thành 21 `moderation` (`0021_drop_payment_subject.sql`), 22 `payments` (`0022_drop_payments.sql`), 23 `matches` (`0023_drop_payment_state.sql`), để khi bị từ chối thì chưa có dữ liệu nào bị bỏ. Migration 21 cũng từ chối nếu còn vụ việc `PAYMENT`. Các số 21–23 bên dưới là thứ tự dự kiến ban đầu.

**Files:** Create `matches/migrations/0021_drop_payment_state.sql`, `moderation/migrations/0022_drop_payment_subject.sql`, `payments/migrations/0023_drop_payments.sql`; Modify ba `migrations.go`, `cmd/migrate/main_test.go` (→ 23); Test: `cmd/migrate/drop_payments_integration_test.go`

- [x] **Step 1: Test thất bại** (áp đến version 20, chèn dữ liệu, áp tiếp):
  - lượt `AWAITING_PAYMENT` và `EXPIRED` → `CANCELLED`, lý do "Kèo không còn thu cọc"; kèo `FULL` nay còn chỗ → `OPEN`;
  - bảng `matches.holds` và schema `payments` không còn;
  - có một dòng trong `payments.receipts`, `transfer_reports` hoặc `refunds` → migration 23 báo lỗi và schema `payments` còn nguyên.
- [x] **Step 2: Migration 21:** đổi dữ liệu như trên; `DROP TABLE matches.holds`; bỏ các cột `deposit_minor`, `payment_recipient`, `payment_instructions`, `payment_instruction_version` của `matches.matches` và `refund_outcome` của `cancellation_audit`; tạo lại `participations_status_check`, `one_active_participation_per_match`, `active_player_schedule` không có hai trạng thái đã bỏ. **Migration 22:** `subject_type` không còn `PAYMENT`.
- [x] **Step 3: Migration 23:**

```sql
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM payments.transfer_reports)
        OR EXISTS (SELECT 1 FROM payments.receipts)
        OR EXISTS (SELECT 1 FROM payments.refunds) THEN
        RAISE EXCEPTION 'payments holds money records: export them and get a retention decision (D-24, D-33) before dropping';
    END IF;
END $$;
DROP SCHEMA payments CASCADE;
```

- [ ] **Step 4** (test đã đạt; phần chạy trên database local chờ chủ dự án đồng ý)**:** `go test -tags=integration ./cmd/migrate -count=1` → PASS. Sao lưu database local rồi chạy `go run ./cmd/migrate`; kiểm còn 1 tài khoản và 62 sân `PUBLISHED`. API bản cũ đang chạy trên database này sẽ lỗi sau bước này: hỏi chủ dự án trước khi chạy, rồi khởi động lại API bản mới.
- [x] **Step 5: Commit** `feat(backend): drop the payment tables, refusing when money records exist`

### Task 9: Tài liệu, kiểm tra và mở PR 3

- [x] Cập nhật `src/backend/README.md`, `internal/modules/README.md`, `README.md`, `docs/OPERATIONS_RUNBOOK.md` (thứ tự triển khai: chờ outbox xử lý hết `matches.payment-required` và `payments.*`, sao lưu, migrate, khởi động API), `PRODUCT.md` (số operation của API), Serena `services/`/`backlog/`.
- [x] Tìm còn sót: `rg -i "payment|refund|deposit|AWAITING_PAYMENT|\bhold" src/backend src/web/lib src/web/app src/web/components docs/api`. Mỗi kết quả còn lại phải là migration cũ, package `payments` rút gọn hoặc test của Task 8.
- [x] Chạy lại toàn bộ kiểm tra của Task 5; review code trước khi mở PR.
