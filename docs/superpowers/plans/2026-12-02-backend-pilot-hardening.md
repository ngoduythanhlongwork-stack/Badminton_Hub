# Backend Pilot Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đóng các tồn đọng backend chặn pilot và chặn việc xây UI: lỗi không được log, email không gửi được, thiếu API đọc cho UI/Admin, rate limit sai sau proxy, outbox thiếu chốt an toàn, N+1, hợp đồng API chưa ổn định.

**Architecture:** Giữ nguyên Go modular monolith và ranh giới module hiện có. Mỗi task là một thay đổi nhỏ có test riêng, không tái cấu trúc module. Hai migration forward-only mới (16, 17); không thêm runtime dependency nào vào `go.mod`.

**Tech Stack:** Go 1.26, stdlib `net/http` + `log/slog` + `net/smtp`, pgx v5, PostgreSQL 17, Redis 7.4.

**Spec:** Kết quả review ngày 2026-12-02 (Serena `mem:checkpoint/team-lead-2026-12-02`), [PRD](../../PRD.md), [ARCHITECTURE_DECISIONS](../../ARCHITECTURE_DECISIONS.md) ADR-011/013/014/016, [DECISIONS](../../specs/DECISIONS.md) D-09/D-10/D-21. Phase 1 (brainstorming) được bỏ qua vì đây là sửa lỗi có nguyên nhân đã xác định.

## Global Constraints

- Thư mục làm việc của mọi lệnh Go: `src/backend`.
- Không thêm dependency vào `go.mod` (hiện có: pgx, go-redis, x/crypto).
- Module không import `internal/` của module khác và không tham chiếu schema của module khác; `internal/architecture` phải xanh.
- Migration forward-only, version toàn cục. Version đang dùng cao nhất là 15. Plan này dùng **16** (identity) và **17** (platform). Không sửa file migration cũ.
- Mã lỗi API là `snake_case` chữ thường. Thông báo cho người dùng bằng tiếng Việt; identifier bằng tiếng Anh.
- Không log credential, token, nội dung email, nội dung chat (ADR-010).
- Integration test cần `docker compose -f infra/compose.yaml up -d --wait` và **cả ba** biến: `TEST_DATABASE_URL=postgres://badminton_hub:local_only_change_me@localhost:54320/postgres?sslmode=disable`, `DATABASE_URL=postgres://badminton_hub:local_only_change_me@localhost:54320/badminton_hub?sslmode=disable`, `REDIS_URL=redis://localhost:6379/0`, `IDENTITY_TOKEN_SECRET=integration-test-only-secret-0123456789abcdef`.
- Baseline trước mỗi commit: `gofmt -l ./cmd ./internal` (không in gì), `go vet ./...`, `go test ./...`, `go test -tags=integration ./... -count=1`, `go build ./...`.
- Commit theo kiểu hiện có: `fix(backend): …`, `feat(backend): …`, `chore: …`.
- ADR mới: **ADR-019** (client IP sau proxy + rate limit), **ADR-020** (email SMTP). ADR-021 dành cho plan frontend.

## Thứ tự và phụ thuộc

| Task | Nội dung | Phụ thuộc | Frontend cần trước slice |
| --- | --- | --- | --- |
| 1 | Line endings + tài liệu agent | — | — |
| 2 | Log lỗi 500 | 1 | F2 |
| 3 | Client IP sau proxy + rate limit | 1 | F2 (BFF gửi `X-Forwarded-For`) |
| 4 | Email SMTP + chặn production | 1 | F3 (Mailpit để lấy link xác minh) |
| 5 | API đọc cho người dùng | 2 | F2–F7 |
| 6 | API đọc và thao tác cho Admin | 5 | F10 |
| 7 | Gia cố outbox | 1 | trước pilot |
| 8 | Bỏ N+1 | 6 | F5 |
| 9 | Vòng đời kèo | 5 | F5–F7 |
| 10 | Moderation, mã lỗi, phân trang | 6 | F6, F9 |
| 11 | OpenAPI + test chống lệch | 5, 6, 8, 9, 10 | F2 (sinh type) |

## Review Focus

1. **Giả mạo `X-Forwarded-For`** khi request đến trực tiếp, không qua proxy tin cậy: header phải bị bỏ qua → test ở Task 3.
2. **Tiêu đề và nội dung email tiếng Việt có dấu**: phải mã hóa đúng RFC 2047 / UTF-8, không thành ký tự lỗi → test ở Task 4.
3. **SMTP treo không trả lời**: worker outbox phải được giải phóng sau timeout, các message khác vẫn chạy → test ở Task 4 và Task 7.
4. **Message độc** (handler luôn lỗi): phải chuyển `dead` sau số lần giới hạn và không chặn message sau nó → test ở Task 7.
5. **Cursor bị sửa hoặc rác**: trả 400 `validation_failed`, không phải 500 → test ở Task 6, 8, 10.

---

### Task 1: Line endings và tài liệu agent khớp repo

**Files:**
- Create: `.gitattributes`
- Modify: `CLAUDE.md` (mục `### Profile: go + next`), `tests/README.md`

- [ ] **Step 1: Xác nhận lỗi hiện tại**

Run (Windows, `core.autocrlf=true`): `cd src/backend && gofmt -l ./cmd ./internal | wc -l`
Expected: `99` (mọi file bị báo vì checkout CRLF).

- [ ] **Step 2: Tạo `.gitattributes`**

```gitattributes
* text=auto eol=lf
*.ps1 text eol=crlf
*.png binary
*.jpg binary
*.ico binary
*.woff2 binary
```

- [ ] **Step 3: Commit rồi làm mới working tree**

Chỉ chạy khi `git status --short` không còn thay đổi chưa commit ngoài `.gitattributes`:

```bash
git add .gitattributes && git commit -m "chore: enforce LF line endings"
git rm --cached -r -q . && git reset --hard
```

- [ ] **Step 4: Xác nhận**

Run: `cd src/backend && gofmt -l ./cmd ./internal`
Expected: không in dòng nào. `git status --short` sạch.

- [ ] **Step 5: Sửa `CLAUDE.md` mục Profile cho khớp repo**

Go `1.24` → `1.26`; dòng Migrations → `embedded forward-only SQL + cmd/migrate (ADR-015)`; dòng Testing bỏ `testify`; `go run ./cmd/server` và `go build … ./cmd/server` → `./cmd/api`; đoạn "Read the relevant guide in `node_modules/next/dist/docs/`" → "Tra context7 `/vercel/next.js` version 16; Next 16 dùng `proxy.ts` thay `middleware.ts`". Trong `tests/README.md` bỏ chữ "Future" ở hai dòng integration/architecture test vì chúng đã tồn tại.

- [ ] **Step 6: Commit**

```bash
git add CLAUDE.md tests/README.md && git commit -m "docs: align agent profile with the actual stack"
```

---

### Task 2: Log lỗi không xác định trước khi trả 500

**Files:**
- Modify: `src/backend/internal/httpapi/r1.go` (struct `R1Routes`, hàm `writeDomainError`)
- Modify: `src/backend/cmd/api/r1.go` (dòng tạo `httpapi.R1Routes{…}`)
- Test: `src/backend/internal/httpapi/r1_test.go`

**Interfaces:**
- Produces: field `R1Routes.Logger *slog.Logger` (nil → `slog.Default()`).

- [ ] **Step 1: Viết test fail**

```go
func TestUnhandledDomainErrorIsLoggedButNotLeaked(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	request := httptest.NewRequest(http.MethodGet, "/api/v1/matches", nil)
	response := httptest.NewRecorder()
	routes.writeDomainError(response, request, errors.New("pgx: connection reset"))
	if response.Code != http.StatusInternalServerError || strings.Contains(response.Body.String(), "pgx") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if !strings.Contains(logs.String(), "pgx: connection reset") || !strings.Contains(logs.String(), `"path":"/api/v1/matches"`) {
		t.Fatalf("logs=%s", logs.String())
	}
}

func TestKnownDomainErrorIsNotLogged(t *testing.T) {
	var logs bytes.Buffer
	routes := R1Routes{Logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	routes.writeDomainError(httptest.NewRecorder(), httptest.NewRequest(http.MethodPost, "/", nil), matches.ErrFull)
	if logs.Len() != 0 {
		t.Fatalf("logs=%s", logs.String())
	}
}
```

- [ ] **Step 2: Chạy để thấy fail**

Run: `go test ./internal/httpapi -run 'TestUnhandledDomainError|TestKnownDomainError' -v`
Expected: FAIL (`unknown field Logger`).

- [ ] **Step 3: Cài đặt**

Thêm field `Logger`. Trong `writeDomainError`, khi không nhánh `case` nào khớp, gọi `logger.Error("unhandled domain error", "request_id", RequestID(r.Context()), "method", r.Method, "path", r.URL.Path, "error", err.Error())` rồi mới trả 500. Trong `cmd/api/r1.go` truyền `Logger: logger`.

- [ ] **Step 4: Chạy lại**

Run: `go test ./internal/httpapi -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "fix(backend): log unhandled errors before returning 500"
```

---

### Task 3: Client IP sau proxy tin cậy và rate limit cho forgot-password/register

**Files:**
- Create: `src/backend/internal/httpapi/clientip.go`, `clientip_test.go`
- Create: `src/backend/internal/modules/identity/migrations/0016_action_attempts.sql`
- Modify: `internal/config/config.go`, `config_test.go`; `internal/httpapi/r1.go`, `r1_test.go`; `cmd/api/r1.go`
- Modify: `internal/modules/identity/migrations.go`, `internal/application/service.go`, `internal/application/types.go`, `internal/postgres/store.go`
- Modify: `.env.example`, `docs/ARCHITECTURE_DECISIONS.md` (ADR-019)
- Test: `internal/modules/identity/identity_integration_test.go`

**Interfaces:**
- Produces: `config.Config.TrustedProxies []netip.Prefix` đọc từ `TRUSTED_PROXY_CIDRS` (CSV, mặc định rỗng; giá trị sai → lỗi khởi động).
- Produces: `httpapi.NewClientIPResolver(trusted []netip.Prefix) ClientIPResolver`; `func (r ClientIPResolver) ClientIP(req *http.Request) string`. Zero value không tin proxy nào.
- Produces: field `R1Routes.ClientIP ClientIPResolver`; `sourceKey` thành method `func (routes R1Routes) sourceKey(r *http.Request) string` (sha256 hex của `ClientIP`).
- Produces: `identity.Service.ForgotPassword(ctx, email, sourceKey string) error`.
- Produces: `Store.CheckAndRecordAction(ctx context.Context, action, subjectKey, sourceKey string, limit int, window, minGap time.Duration, now time.Time) error` trả `ErrRateLimited`.

**Quyết định mới cần PO xác nhận (D-10 chỉ quy định resend và login):**
- `forgot-password`: tối đa 5 lần/24 giờ và cách nhau tối thiểu 60 giây cho mỗi cặp (email đã chuẩn hóa, nguồn). Áp dụng cả với email không tồn tại để không lộ tài khoản.
- `register`: tối đa 10 lần/giờ cho mỗi nguồn (`subjectKey = "*"`, `minGap = 0`).

- [ ] **Step 1: Viết test resolver**

```go
func TestClientIP(t *testing.T) {
	trusted := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	cases := []struct {
		name, remote, forwarded, want string
		trusted                       []netip.Prefix
	}{
		{"no trusted proxy ignores header", "203.0.113.10:4321", "198.51.100.7", "203.0.113.10", nil},
		{"trusted proxy uses forwarded client", "10.0.0.9:5000", "198.51.100.7", "198.51.100.7", trusted},
		{"rightmost untrusted beats spoofed entry", "10.0.0.9:5000", "1.2.3.4, 198.51.100.7, 10.0.0.5", "198.51.100.7", trusted},
		{"untrusted remote ignores header", "203.0.113.10:4321", "198.51.100.7", "203.0.113.10", trusted},
		{"malformed header falls back", "10.0.0.9:5000", "not-an-ip", "10.0.0.9", trusted},
		{"all entries trusted falls back", "10.0.0.9:5000", "10.0.0.5", "10.0.0.9", trusted},
	}
	for _, c := range cases {
		request := httptest.NewRequest(http.MethodPost, "/", nil)
		request.RemoteAddr = c.remote
		request.Header.Set("X-Forwarded-For", c.forwarded)
		if got := NewClientIPResolver(c.trusted).ClientIP(request); got != c.want {
			t.Errorf("%s: got %q want %q", c.name, got, c.want)
		}
	}
}
```

Đổi test cũ `TestSourceKeyUsesRemoteAddressNotForwardedHeader` sang gọi `R1Routes{}.sourceKey(request)`.

- [ ] **Step 2: Chạy để thấy fail** — `go test ./internal/httpapi -run 'TestClientIP|TestSourceKey' -v` → FAIL (chưa có `NewClientIPResolver`).

- [ ] **Step 3: Cài đặt resolver và config**

`ClientIP`: nếu IP của `RemoteAddr` không thuộc `trusted` → trả IP đó. Ngược lại duyệt `X-Forwarded-For` từ phải sang trái, trả entry hợp lệ đầu tiên không thuộc `trusted`; không có thì trả IP của `RemoteAddr`. Thêm test config: `TRUSTED_PROXY_CIDRS="10.0.0.0/8,192.168.0.0/16"` → 2 prefix; `"abc"` → lỗi.

- [ ] **Step 4: Migration 16**

```sql
CREATE TABLE identity.action_attempts (
    action text NOT NULL CHECK (action <> ''),
    subject_key text NOT NULL,
    source_key text NOT NULL,
    created_at timestamptz NOT NULL
);
CREATE INDEX identity_action_attempts_window_idx
    ON identity.action_attempts (action, subject_key, source_key, created_at);
```

Đăng ký trong `identity/migrations.go` với version `16`, name `action_attempts`.

- [ ] **Step 5: Viết integration test rate limit**

`TestForgotPasswordIsRateLimitedPerEmailAndSource` dùng clock giả truyền qua `identity.Config.Clock`:
- lần 1 → `nil`; gọi lại ngay → `ErrRateLimited`;
- tiến clock 61 giây mỗi lần, lần thứ 5 → `nil`, lần thứ 6 → `ErrRateLimited`;
- cùng email, `sourceKey` khác → `nil`;
- email không tồn tại tuân theo đúng các giới hạn trên.

`TestRegisterIsRateLimitedPerSource`: 10 email khác nhau cùng nguồn → thành công; lần 11 → `ErrRateLimited`; nguồn khác → thành công.

- [ ] **Step 6: Cài đặt** `CheckAndRecordAction` (một transaction, advisory lock theo `action|subject|source` như `CompleteLoginAttempt`), gọi từ `ForgotPassword` (trước khi tra tài khoản) và `Register` (trước khi hash mật khẩu). HTTP: `forgotPassword` truyền `routes.sourceKey(r)`; mọi chỗ `sourceKey(r)` đổi sang method.

- [ ] **Step 7: Chạy** — `go test ./... && go test -tags=integration ./internal/modules/identity ./cmd/api -count=1` → PASS.

- [ ] **Step 8: Ghi ADR-019 và `.env.example`**

ADR-019: API chỉ tin `X-Forwarded-For` khi kết nối đến từ `TRUSTED_PROXY_CIDRS`; lấy entry không tin cậy bên phải nhất; các giới hạn ở trên; lý do: ADR-011 bắt buộc reverse proxy nên `RemoteAddr` là IP proxy. Thêm `TRUSTED_PROXY_CIDRS=` vào `.env.example`.

- [ ] **Step 9: Commit** — `git commit -am "feat(backend): resolve client IP behind trusted proxies and rate-limit password reset and registration"`

---

### Task 4: Gửi email qua SMTP và chặn production khi chưa cấu hình

**Files:**
- Create: `src/backend/internal/platform/smtpmail/smtpmail.go`, `smtpmail_test.go`
- Create: `src/backend/cmd/api/email.go`, `email_test.go`
- Modify: `internal/config/config.go`, `config_test.go`, `cmd/api/r1.go`
- Modify: `infra/compose.yaml` (service `mailpit`), `.env.example`, `README.md`, `docs/OPERATIONS_RUNBOOK.md`, `docs/ARCHITECTURE_DECISIONS.md` (ADR-020, cập nhật Open decision 1)

**Interfaces:**
- Produces: `smtpmail.Config{Host string; Port int; Username, Password, From string; RequireTLS bool; Timeout time.Duration}`; `smtpmail.Message{To, Subject, TextBody, MessageID string}`; `smtpmail.New(Config) (*Sender, error)`; `func (s *Sender) Send(ctx context.Context, m Message) error`.
- Produces: config `EmailDelivery` (`EMAIL_DELIVERY`: `capture` mặc định | `smtp`), `SMTPHost`, `SMTPPort` (mặc định 587), `SMTPUsername`, `SMTPPassword`, `EmailFrom`, `WebBaseURL` (`WEB_BASE_URL`, mặc định `http://localhost:3000`).
- Produces (`cmd/api/email.go`): `identityMailer` hiện thực `identity.EmailSender`; `notificationMailer` hiện thực `notifications.EmailSender`. Cả hai nhận `send func(context.Context, smtpmail.Message) error` và `webBaseURL string`.
- Hợp đồng với frontend: link xác minh là `{WEB_BASE_URL}/verify-email?token=…`, link đặt lại là `{WEB_BASE_URL}/reset-password?token=…`, link thông báo là `{WEB_BASE_URL}{ActionPath}`.

**Quy tắc cấu hình:** `APP_ENV=production` bắt buộc `EMAIL_DELIVERY=smtp`, `WEB_BASE_URL` là HTTPS và SMTP dùng `RequireTLS=true`. `EMAIL_DELIVERY=smtp` bắt buộc có `SMTP_HOST` và `EMAIL_FROM`.

**Nội dung email cố định:**
- `VERIFY_EMAIL` — Subject: `Xác minh email cho Badminton Hub`. Body: `Chào bạn,\n\nNhấn vào liên kết sau để xác minh email (hiệu lực đến {ExpiresAt theo Asia/Ho_Chi_Minh, định dạng 02/01/2006 15:04}):\n{link}\n\nNếu bạn không đăng ký, hãy bỏ qua email này.`
- `RESET_PASSWORD` — Subject: `Đặt lại mật khẩu Badminton Hub`. Body cùng cấu trúc, câu cuối: `Nếu bạn không yêu cầu, hãy bỏ qua email này.`
- Thông báo — Subject và Body lấy từ `notifications.EmailMessage`; nếu `ActionPath` khác rỗng thì nối `\n\n{link}`.

- [ ] **Step 1: Viết test `smtpmail` với SMTP giả trong process**

Test dựng `net.Listen("tcp","127.0.0.1:0")` nói giao thức SMTP tối thiểu (không TLS, `RequireTLS=false`):
- `TestSendDeliversUTF8Message`: gửi Subject `Xác minh email cho Badminton Hub`; server ghi lại. Assert: envelope `MAIL FROM`/`RCPT TO` đúng; `mime.WordDecoder` giải mã header Subject ra đúng chuỗi gốc; có `Content-Type: text/plain; charset=UTF-8`; header `Message-ID` chứa `MessageID`; body giải mã ra đúng nội dung có dấu.
- `TestSendHonoursContextDeadline`: server accept rồi im lặng; `ctx` timeout 200ms; `Send` trả lỗi trong dưới 1 giây.
- `TestRequireTLSRefusesPlainServer`: `RequireTLS=true` với server không quảng bá `STARTTLS` → lỗi, server không nhận lệnh `AUTH`.

- [ ] **Step 2: Chạy để thấy fail** — `go test ./internal/platform/smtpmail -v` → FAIL (package chưa có).

- [ ] **Step 3: Cài đặt `Send`**

Không dùng `smtp.SendMail` vì nó không nhận `context`. Trình tự: `net.Dialer.DialContext` → đặt `conn.SetDeadline` theo deadline của `ctx` (hoặc `Timeout`) → `smtp.NewClient` → `StartTLS` nếu server hỗ trợ (bắt buộc khi `RequireTLS`) → `Auth(smtp.PlainAuth)` nếu có `Username` → `Mail`/`Rcpt`/`Data`. Subject mã hóa bằng `mime.QEncoding.Encode("UTF-8", …)`; body gửi `Content-Transfer-Encoding: base64`.

- [ ] **Step 4: Viết test adapter và config**

`email_test.go`: `identityMailer` với `webBaseURL="https://app.example"` và token `abc` tạo body chứa `https://app.example/verify-email?token=abc`; kind `RESET_PASSWORD` chứa `/reset-password?token=abc`; `notificationMailer` với `ActionPath="/matches/m1"` chứa `https://app.example/matches/m1`.
`config_test.go`: production thiếu `EMAIL_DELIVERY` → lỗi chứa `EMAIL_DELIVERY`; `smtp` thiếu `SMTP_HOST` → lỗi; production với `WEB_BASE_URL=http://…` → lỗi; development không đặt gì → `EmailDelivery=="capture"`.

- [ ] **Step 5: Cài đặt adapter, config và chọn sender trong `composeR1`**

Khi `cfg.EmailDelivery == "smtp"` dùng hai mailer; ngược lại giữ `CaptureEmailSender` như hiện tại (integration test truyền `config.Config{}` nên vẫn dùng capture).

- [ ] **Step 6: Thêm Mailpit vào `infra/compose.yaml`**

Service `mailpit` (image `axllent/mailpit`, ghim tag ổn định hiện hành khi thực thi), cổng `127.0.0.1:1025:1025` (SMTP) và `127.0.0.1:8025:8025` (web UI/API). `.env.example` thêm `EMAIL_DELIVERY=smtp`, `SMTP_HOST=localhost`, `SMTP_PORT=1025`, `EMAIL_FROM=no-reply@badmintonhub.local`, `WEB_BASE_URL=http://localhost:3000`. README: mở `http://localhost:8025` để đọc email dev.

- [ ] **Step 7: Chạy** — baseline đầy đủ → PASS. Kiểm tra tay: chạy API với cấu hình trên, `POST /api/v1/auth/register`, email xuất hiện trong Mailpit với tiêu đề tiếng Việt đúng dấu.

- [ ] **Step 8: Ghi ADR-020, cập nhật runbook** (biến môi trường production, cảnh báo email có thể gửi trùng khi outbox giao lại; `Message-ID` ổn định theo idempotency key).

- [ ] **Step 9: Commit** — `git commit -am "feat(backend): deliver email over SMTP and refuse production without it"`

---

### Task 5: API đọc cho người dùng đã đăng nhập

**Files:**
- Modify: `internal/httpapi/r1.go`, `r2.go`, `r3.go` (route + handler), `writeDomainError` (map `identity.ErrNotFound` → 404)
- Modify: identity `application/permissions.go`, `application/types.go`, `postgres/permissions.go`, `module.go`
- Modify: `internal/modules/matches/matches.go`, `activity.go`; `moderation/moderation.go`; `notifications/notifications.go`
- Test: `src/backend/cmd/api/read_api_integration_test.go` (mới, tag `integration`)

**Interfaces:**
- Produces: `identity.ErrNotFound`; `(*identity.Service).Permissions(ctx, accountID string) ([]PermissionGrant, error)` (chỉ grant còn hiệu lực); `(*identity.Service).MyOrganizerApplication(ctx, accountID string) (OrganizerApplication, error)` (đơn mới nhất, không có → `ErrNotFound`).
- Produces: `matches.Service.MyParticipation(ctx, accountID, matchID string) (Participation, error)` (lượt mới nhất theo `created_at`, có `Hold`; không có → `ErrNotFound`), qua method mới `ActivityRepository.LatestParticipation`.
- Produces: `moderation.Block{AccountID string; CreatedAt time.Time}`; `(*moderation.Service).Blocks(ctx, actor string) ([]Block, error)` (chỉ block đang active).
- Produces: `(*notifications.Service).EmailReminders(ctx, accountID string) (bool, error)`.

**Route mới (đều cần đăng nhập):**

| Route | Response 200 |
| --- | --- |
| `GET /api/v1/me` | `{"account":{id,email,state,emailVerifiedAt},"permissions":[{"permission","scopeType","scopeId"}]}` |
| `GET /api/v1/me/organizer-application` | như `organizerResponse`; 404 `not_found` nếu chưa nộp |
| `GET /api/v1/matches/{matchID}/participation` | như `participationResponse`; 404 nếu chưa có lượt |
| `GET /api/v1/me/blocks` | `{"items":[{"accountId","createdAt"}]}` |
| `GET /api/v1/me/notification-preferences` | `{"emailReminders":bool}` |

- [ ] **Step 1: Viết integration test `TestSelfReadAPIsOverHTTP`**

Dùng lại helper `registerVerifyLogin`, `completeOnboarding`, `requestJSON`, `stringField` của `r3_integration_test.go`. Assert:
- `GET /me` của player: `account.email` đúng, `permissions` rỗng; sau khi Admin duyệt đơn tổ chức, `permissions` chứa `matches.publish.own`;
- `GET /me/organizer-application` trước khi nộp → 404; sau khi nộp → `status=="PENDING"`;
- `GET /matches/{id}/participation` trước khi join → 404; sau join → `status=="JOINED"`; tài khoản khác → 404;
- `PUT /me/blocks/{id}` rồi `GET /me/blocks` → 1 item; `DELETE` rồi `GET` → rỗng;
- `GET /me/notification-preferences` mặc định `true`; sau `PUT` `false` → `false`;
- mọi route trên không có token → 401 `authentication_required`.

- [ ] **Step 2: Chạy để thấy fail** — `go test -tags=integration ./cmd/api -run TestSelfReadAPIsOverHTTP -count=1 -v` → FAIL (404 `route_not_found`).

- [ ] **Step 3: Cài đặt** service method, handler và route theo bảng.

- [ ] **Step 4: Chạy lại** — baseline đầy đủ → PASS.

- [ ] **Step 5: Commit** — `git commit -am "feat(backend): add self-service read endpoints needed by the web client"`

---

### Task 6: API đọc và thao tác cho Admin

**Files:**
- Create: `src/backend/internal/platform/cursor/cursor.go`, `cursor_test.go`
- Modify: `internal/httpapi/r1.go`, `r3.go`; identity `application/permissions.go`, `types.go`, `postgres/permissions.go`, `module.go`; `moderation/moderation.go`; `venues/venues.go`
- Test: `src/backend/cmd/api/admin_api_integration_test.go` (mới)

**Interfaces:**
- Produces: `cursor.Encode(at time.Time, id string) string`; `cursor.Decode(value string) (time.Time, string, error)`; `cursor.ErrInvalid`. Định dạng: base64url không padding của `RFC3339Nano + "|" + id`.
- Produces: `identity.OrganizerApplicationPage{Items []OrganizerApplication; NextCursor string}`; `(*identity.Service).ListOrganizerApplications(ctx, adminID, status string, limit int, cursor string) (OrganizerApplicationPage, error)` (cần `PermissionOrganizerReview` GLOBAL; sắp theo `submitted_at, id`).
- Produces: `moderation.CasePage{Items []Case; NextCursor string}`; `moderation.AuditEntry{ActorID, Action, BeforeState, AfterState, Reason string; CreatedAt time.Time}`; `moderation.CaseDetail{Case Case; Audit []AuditEntry}`; `(*moderation.Service).ListCases(ctx, status string, limit int, cursor string) (CasePage, error)`; `(*moderation.Service).CaseDetail(ctx, caseID string) (CaseDetail, error)`.
- Produces: `venues.Service.ListManaged(ctx, userID string, status Status, limit int, cursor string) (Page, error)` (quyền global thấy tất cả; manager chỉ thấy sân được gán).

**Route mới:**

| Route | Quyền | Ghi chú |
| --- | --- | --- |
| `GET /api/v1/admin/organizer-applications?status=&limit=&cursor=` | `identity.organizer.review` | `{"items":[…],"nextCursor":""}` |
| `POST /api/v1/admin/accounts/{accountID}/state` | `identity.account.manage` | body `{"state","rationale"}` → 204; gọi `SetAccountState` đã có |
| `GET /api/v1/admin/moderation/cases?status=&limit=&cursor=` | `identity.account.manage` | sắp `created_at, id` |
| `GET /api/v1/admin/moderation/cases/{caseID}` | `identity.account.manage` | `{"case":…,"audit":[…]}` |
| `GET /api/v1/admin/venues?status=&limit=&cursor=` | quyền quản lý sân | gồm cả `DRAFT`, `HIDDEN` |

`limit` mặc định 20, tối đa 100. Cursor không giải mã được → `ErrInvalid` của module → 400 `validation_failed`.

- [ ] **Step 1: Viết test `cursor`** — round-trip `Encode`/`Decode` giữ nguyên thời gian (nano) và id; `Decode("%%%")`, `Decode("")`, `Decode(base64url("no-separator"))` → `ErrInvalid`.

- [ ] **Step 2: Viết integration test `TestAdminAPIsOverHTTP`**

- 3 đơn tổ chức PENDING: `limit=2` trả 2 item và `nextCursor` khác rỗng; trang 2 trả 1 item, `nextCursor` rỗng; `status=APPROVED` chỉ trả đơn đã duyệt;
- player thường gọi từng route admin → 403 `forbidden`;
- `cursor=abc` → 400 `validation_failed`;
- `POST …/accounts/{id}/state` `SUSPENDED` → 204; token cũ của tài khoản đó gọi `GET /me` → 401; Admin tự khóa chính mình → 400 `validation_failed`;
- 2 case moderation: list trả đủ, `status=SUBMITTED` lọc đúng; detail sau `assign` có 1 audit entry `ASSIGN`;
- `GET /admin/venues?status=DRAFT` thấy sân chưa publish mà `GET /venues` không trả.

- [ ] **Step 3: Chạy để thấy fail**, **Step 4: Cài đặt**, **Step 5: Chạy baseline** → PASS.

- [ ] **Step 6: Commit** — `git commit -am "feat(backend): add admin queue, account state and venue management read endpoints"`

---

### Task 7: Gia cố outbox

**Files:**
- Create: `src/backend/internal/platform/migrations/sql/0017_outbox_dead_letter.sql`
- Modify: `internal/platform/migrations/catalog.go` (`PlatformCatalog` trả thêm version 17), `catalog_test.go`
- Modify: `internal/platform/outbox/outbox.go`, `outbox_integration_test.go`
- Modify: `internal/platform/metrics/http.go`, `http_test.go`; `cmd/api/main.go`, `cmd/api/r1.go` (maintenance)
- Modify: `infra/alerts.yml`, `docs/OPERATIONS_RUNBOOK.md`, `docs/ARCHITECTURE_DECISIONS.md` (bổ sung ADR-016)

**Interfaces:**
- Produces: `outbox.Worker.MaxAttempts int` (mặc định 10), `outbox.Worker.HandlerTimeout time.Duration` (mặc định 20s; `defaults()` trả lỗi nếu `>= Lease`).
- Produces: `outbox.Purge(ctx context.Context, pool *pgxpool.Pool, before time.Time, limit int) (int64, error)`.
- Produces: `outbox.Stats{Pending, Dead int64; OldestPendingSeconds float64}`; `outbox.ReadStats(ctx, pool, now time.Time) (Stats, error)`.
- Produces: `metrics.HTTP.Extra func(io.Writer)` được gọi cuối `ServeHTTP`.

- [ ] **Step 1: Xác nhận tên constraint hiện có**

Run: `docker exec badminton-hub-postgres-1 psql -U badminton_hub -d badminton_hub -c "\d platform.outbox_messages"`
Expected: có `outbox_messages_status_check`. Nếu tên khác, dùng tên thực tế trong Step 2.

- [ ] **Step 2: Migration 17**

```sql
ALTER TABLE platform.outbox_messages DROP CONSTRAINT outbox_messages_status_check;
ALTER TABLE platform.outbox_messages ADD CONSTRAINT outbox_messages_status_check
    CHECK (status IN ('pending', 'processing', 'processed', 'dead'));
ALTER TABLE platform.outbox_messages ADD COLUMN dead_at timestamptz;
CREATE INDEX outbox_messages_processed_idx
    ON platform.outbox_messages (processed_at) WHERE status = 'processed';
```

- [ ] **Step 3: Viết integration test**

- `TestPoisonMessageGoesDeadAndDoesNotBlockOthers`: `MaxAttempts=2`, clock giả; topic `a` luôn lỗi, topic `b` thành công. Gọi `processBatch` 3 lần, mỗi lần tiến clock 10 giây. Assert: message `a` có `status='dead'`, `dead_at` khác NULL, `attempt_count=2`; message `b` `processed`; lần gọi thứ 4 không claim `a`.
- `TestHandlerTimeoutReleasesWorker`: handler chờ `<-ctx.Done()` rồi trả `ctx.Err()`; `HandlerTimeout=50ms`; `processBatch` trả về trong dưới 2 giây; message về `pending`, `last_error` khác NULL.
- `TestPurgeDeletesOnlyOldProcessed`: 1 processed 40 ngày, 1 processed 1 ngày, 1 pending 40 ngày; `Purge(now-30d)` trả 1 và chỉ xóa bản đầu.
- `TestReadStats`: 2 pending (cũ nhất 90 giây), 1 dead → `Pending==2`, `Dead==1`, `OldestPendingSeconds` trong khoảng 89–91.

- [ ] **Step 4: Chạy để thấy fail**, **Step 5: Cài đặt**

Trong `processBatch`: bọc handler bằng `context.WithTimeout(ctx, w.HandlerTimeout)`; khi lỗi và `message.Attempt >= w.MaxAttempts` thì cập nhật `status='dead', dead_at=now, lease_token=NULL, lease_until=NULL, last_error=…` (điều kiện theo lease như `retry`) và log `Error`. Maintenance trong `cmd/api/r1.go` gọi `outbox.Purge(ctx, pool, now.Add(-30*24*time.Hour), 1000)`. `main.go` gán `httpMetrics.Extra` ghi 3 gauge `badminton_outbox_pending`, `badminton_outbox_dead`, `badminton_outbox_oldest_pending_seconds` (query timeout 1 giây; lỗi thì bỏ qua không ghi).

- [ ] **Step 6: Alert và runbook**

`infra/alerts.yml`: `OutboxDeadMessages` (`badminton_outbox_dead > 0` trong 5 phút), `OutboxBacklogStale` (`badminton_outbox_oldest_pending_seconds > 300` trong 10 phút). Runbook: câu lệnh đưa message `dead` về `pending` sau khi sửa nguyên nhân:
`UPDATE platform.outbox_messages SET status='pending', attempt_count=0, available_at=now(), dead_at=NULL WHERE id=$1 AND status='dead';`

- [ ] **Step 7: Chạy baseline** → PASS. **Step 8: Commit** — `git commit -am "feat(backend): add outbox dead-lettering, handler timeout, purge and backlog metrics"`

---

### Task 8: Bỏ N+1 trong gợi ý và danh sách kèo

**Files:**
- Modify: `internal/modules/moderation/moderation.go`; `internal/modules/recommendations/recommendations.go`, `recommendations_test.go`
- Modify: `internal/modules/matches/postgres.go` (`PublicList`), `matches.go`, `postgres_integration_test.go`

**Interfaces:**
- Consumes: `cursor.Encode/Decode` (Task 6).
- Produces: `(*moderation.Service).BlockedAny(ctx context.Context, actor string, others []string) (map[string]bool, error)` (một query `= ANY($2)`, xét cả hai chiều chặn).
- Changes: `recommendations.InteractionPolicy` chỉ còn `BlockedAny`. `matches.InteractionPolicy` giữ nguyên `Blocked`.
- Changes: `matches.Page.NextCursor` là cursor mờ của `(start_at, id)`; danh sách sắp `start_at ASC, id ASC`.

- [ ] **Step 1: Test gợi ý** — `TestRecommendChecksBlocksOnce`: policy giả đếm số lần gọi; 3 candidate của 2 host, host B bị chặn. Assert `calls == 1` và kết quả chỉ còn candidate của host A.

- [ ] **Step 2: Test danh sách** — `TestPublicListOrdersByStartAndPaginates` (integration): tạo 3 kèo OPEN với giờ bắt đầu +72h, +24h, +48h (thứ tự tạo cố ý lệch). `limit=2` trả [+24h, +48h] và `NextCursor` khác rỗng; trang 2 trả [+72h], `NextCursor` rỗng; `Cursor="abc"` → `ErrInvalid`; `Occupied` của kèo có Host chơi bằng 1.

- [ ] **Step 3: Chạy để thấy fail**, **Step 4: Cài đặt**

`Recommend`: gọi `BlockedAny(ctx, player, hostIDs)` một lần trước vòng lặp. `PublicList`: một câu `SELECT` trả đủ cột của `get` kèm subquery `occupied`, điều kiện keyset `(m.start_at, m.id) > ($n, $m)`, `ORDER BY m.start_at, m.id LIMIT $1`; bỏ vòng lặp gọi `r.get`.

- [ ] **Step 5: Chạy** — baseline đầy đủ, gồm `go test -tags=integration ./cmd/api -run TestD24RecommendationPilotLoad -count=1 -v` → PASS, ghi lại p95 mới vào `docs/BACKEND_IMPLEMENTATION_PLAN.md`.

- [ ] **Step 6: Commit** — `git commit -am "perf(backend): batch block checks and list matches in one ordered query"`

---

### Task 9: Vòng đời kèo — xem chi tiết, hết chỗ, duyệt sau giờ bắt đầu

**Files:**
- Modify: `internal/modules/matches/matches.go` (`Detail`, `Join`), `postgres.go` (`PublicDetail`, `get`, `Join`, `Decide`)
- Modify: `internal/httpapi/r1.go` (`matchDetail`, helper `optionalAuth`), `auth.go`
- Test: `internal/modules/matches/postgres_integration_test.go`, `internal/httpapi/auth_test.go`, `cmd/api/r3_integration_test.go`

**Interfaces:**
- Changes: `matches.Service.Detail(ctx, viewerID, matchID string) (Match, error)`. `viewerID` rỗng nghĩa là khách.
- Produces: `httpapi.OptionalAuth(authenticator Authenticator, next http.Handler) http.Handler`: không có header `Authorization` → đi tiếp không có principal; có header nhưng sai → 401 `invalid_access_token`.

**Hành vi mới:**
- `GET /matches/{id}` trả kèo ở mọi trạng thái trừ `DRAFT`; `DRAFT` chỉ trả cho Host của kèo, người khác nhận 404 `not_found`. Không còn 409 khi kèo đã bắt đầu, hoàn tất hoặc hủy.
- `Join` vào kèo `IN_PROGRESS`/`COMPLETED`/`CANCELLED` hoặc đã qua giờ bắt đầu → 409 `match_not_open`; kèo `FULL` → 409 `match_full`. Dùng `s.now()`, không dùng `time.Now()` trong repository.
- `Approve` khi kèo đã qua giờ bắt đầu hoặc không ở `OPEN`/`FULL` → 409 `match_not_open`.

- [ ] **Step 1: Viết test**

- `TestOptionalAuth` (unit): không header → handler chạy, `PrincipalFromContext` trả `false`; header hợp lệ → có principal; header sai → 401.
- `TestDetailVisibility` (integration, gọi service): kèo `DRAFT` với `viewerID=""` → `ErrNotFound`, với Host → trả về; sau `CancelMatch` → trả `Status==CANCELLED` cho khách.
- `TestJoinFullMatchReturnsErrFull`: kèo capacity 1 đã đủ → `Join` trả `ErrFull`.
- `TestApproveAfterStartIsRejected`: kèo `APPROVAL_REQUIRED` có 1 lượt `REQUESTED`; gọi `repo.Decide(…, ParticipationJoined, "", start.Add(time.Minute))` → `ErrNotOpen`, lượt vẫn `REQUESTED`.
- Bổ sung vào `TestR3ClosedLoopJourneyOverHTTP`: sau khi kèo hoàn tất, `GET /matches/{id}` không token → 200 với `status=="COMPLETED"`.

- [ ] **Step 2: Chạy để thấy fail**, **Step 3: Cài đặt**, **Step 4: Chạy baseline** → PASS.

- [ ] **Step 5: Commit** — `git commit -am "fix(backend): expose match detail after start, report full matches and block late approvals"`

---

### Task 10: Moderation an toàn, mã lỗi thống nhất, phân trang phòng chat và thông báo

**Files:**
- Modify: `internal/modules/moderation/moderation.go`; Create: `internal/modules/moderation/moderation_integration_test.go`
- Modify: `internal/modules/communication/communication.go`; Create: `communication_integration_test.go`
- Modify: `internal/modules/notifications/notifications.go`, `notifications_integration_test.go`
- Modify: `internal/httpapi/r2.go`, `r3.go`; Test: `internal/httpapi/r3_test.go` (mới)

**Interfaces:**
- Consumes: `cursor.Encode/Decode` (Task 6).
- Changes: `moderation.ReportRequest{ReporterID, SubjectType, SubjectID, TargetActorID, Reason, Description, EvidenceRef string}`; `(*moderation.Service).Report(ctx, ReportRequest) (Case, error)`.
- Changes: `communication.Page{Messages []Message; NextCursor string}`; `(*communication.Service).List(ctx, actor, matchID string, limit int, cursor string) (Page, error)`.
- Changes: `notifications.Page{Items []Notification; NextCursor string}`; `(*notifications.Service).List(ctx, recipient string, limit int, cursor string) (Page, error)`.

**Hành vi mới:**
- `reportAbuse` decode vào struct request riêng chỉ gồm `subjectType, subjectId, targetActorId, reason, description, evidenceRef`. Field khác (`status`, `assigneeId`, `linkedCaseId`…) → 400 `invalid_json` nhờ `DisallowUnknownFields`.
- `Assign` chỉ hợp lệ từ `SUBMITTED` hoặc `REOPENED`; `IN_REVIEW` với cùng assignee thì trả lại case (idempotent); còn lại → `ErrConflict`.
- `Decide` chỉ hợp lệ từ `IN_REVIEW` → ngược lại `ErrConflict`.
- Phòng chat: trả `limit` tin **mới nhất** theo thứ tự thời gian tăng dần; `nextCursor` trỏ về các tin cũ hơn. (Hiện tại trả 50 tin cũ nhất nên phòng có hơn 50 tin không bao giờ thấy tin mới.)
- Thông báo: sắp `created_at DESC, id DESC` theo keyset; response thêm `nextCursor`.
- Mọi mã lỗi trong `r3.go` về chữ thường: `IDEMPOTENCY_KEY_REQUIRED` → `idempotency_key_required`, thông báo `A valid Idempotency-Key header is required.` như `r1.go`/`r2.go`.

- [ ] **Step 1: Viết test**

- `TestIdempotencyErrorCodeIsLowercase` (unit): gọi trực tiếp `R1Routes{}.sendRoomMessage`, `recordAttendance`, `submitReview`, `correctAttendance`, `correctReview` với request không có `Idempotency-Key`; mỗi cái trả 400 và `error.code == "idempotency_key_required"`.
- `TestReportRejectsServerOwnedFields` (unit, `reportAbuse` với body có `"status":"RESOLVED"`) → 400 `invalid_json`.
- `TestCaseTransitions` (integration): `Decide` trên case `SUBMITTED` → `ErrConflict`; `Assign` → `IN_REVIEW`; `Assign` lần hai cùng admin → không lỗi, audit vẫn 1 dòng `ASSIGN`; admin khác `Assign` → `ErrConflict`; `Decide(resolved=true)` → `RESOLVED`; `Assign` trên `RESOLVED` → `ErrConflict`.
- `TestRoomListReturnsNewestPage` (integration): 5 tin `m1..m5`; `List(limit=2, cursor="")` → `[m4, m5]`, `NextCursor` khác rỗng; trang kế → `[m2, m3]`; trang cuối → `[m1]`, `NextCursor` rỗng; cursor rác → `ErrInvalid`.
- `TestNotificationListPaginates` (integration): 3 thông báo, `limit=2` → 2 mới nhất + cursor; trang kế → 1.

- [ ] **Step 2: Chạy để thấy fail**, **Step 3: Cài đặt**, **Step 4: Chạy baseline** (E2E R3 phải vẫn xanh) → PASS.

- [ ] **Step 5: Commit** — `git commit -am "fix(backend): harden moderation input and transitions, unify error codes, paginate room and notifications"`

---

### Task 11: Hợp đồng OpenAPI và test chống lệch

**Files:**
- Create: `docs/api/openapi.json`
- Create: `src/backend/internal/httpapi/openapi_test.go`
- Modify: `README.md` (trỏ tới contract), `docs/ARCHITECTURE_DECISIONS.md` (bổ sung ADR-014: contract là `docs/api/openapi.json`)

**Interfaces:**
- Produces: `docs/api/openapi.json` (OpenAPI 3.1.0, JSON để parse bằng stdlib). Plan frontend sinh type TypeScript từ file này.

**Quy ước trong file:**
- Mỗi operation có `operationId` trùng tên handler Go (`joinMatch`, `listMatches`…), ít nhất một response 2xx và response `default` tham chiếu `#/components/schemas/ErrorBody`.
- `components.securitySchemes.bearerAuth` (http bearer); route công khai khai báo `"security": []`.
- Lệnh cần idempotency khai báo header parameter bắt buộc `Idempotency-Key` (tối đa 128 ký tự).
- Schema `ErrorBody.error.code` là `enum` liệt kê toàn bộ mã lỗi đang phát ra trong `internal/httpapi`.
- Schema response viết theo đúng các hàm `*Response` và struct có tag `json` hiện tại; không đổi tên field nào.

- [ ] **Step 1: Viết test fail**

`TestOpenAPIMatchesRegisteredRoutes`: dùng `go/parser` đọc mọi file `.go` không phải test trong package, lấy các string literal khớp `^(GET|POST|PUT|PATCH|DELETE) /api/v1/`; đọc `../../../../docs/api/openapi.json`; so hai tập `METHOD path` theo cả hai chiều và in phần chênh lệch.
`TestOpenAPIOperationsAreComplete`: mỗi operation có `operationId` duy nhất, có response 2xx và `default`.
`TestOpenAPIListsEveryErrorCode`: mọi literal ở vị trí tham số `code` của `WriteError` và mọi `code` gán trong `writeDomainError` đều nằm trong `enum` của `ErrorBody`.

- [ ] **Step 2: Chạy để thấy fail** — `go test ./internal/httpapi -run TestOpenAPI -v` → FAIL (chưa có file).

- [ ] **Step 3: Viết `docs/api/openapi.json`** cho toàn bộ route sau Task 5, 6, 9, 10.

- [ ] **Step 4: Chạy** — `go test ./internal/httpapi -run TestOpenAPI -v` → PASS; baseline đầy đủ → PASS.

- [ ] **Step 5: Commit** — `git commit -am "docs(backend): publish the OpenAPI contract with a drift test"`

---

## Ngoài phạm vi plan này

- **Tái cấu trúc module** (đưa 8 module phẳng về layout `internal/application|postgres`, tách `httpapi/r1|r2|r3.go` theo module): làm sau khi UI đã dùng thật và hợp đồng API ổn định.
- **Redis**: vẫn chỉ được ping. Giữ nguyên cho tới khi có nhu cầu cache đo được.
- **Object storage, map/geocoding**: vẫn là quyết định mở; avatar và ảnh bằng chứng chưa upload được.
- **Staging**: chạy lại D-24 trên môi trường tương đương production và diễn tập restore cần hạ tầng hosting chưa được chọn.

## Quyết định cần bạn xác nhận trước khi thực thi

1. Giới hạn mới ở Task 3 (forgot-password 5 lần/24 giờ + cách 60 giây; register 10 lần/giờ/nguồn).
2. Dùng SMTP chung thay vì SDK của một nhà cung cấp (Task 4), để nhà cung cấp email vẫn thay được bằng cấu hình.
3. Chi tiết kèo công khai ở mọi trạng thái trừ `DRAFT` (Task 9).
