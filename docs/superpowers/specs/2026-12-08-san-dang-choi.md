# Spec "Sân đang chơi": thêm nhịp thể thao cho trang sau đăng nhập

Trạng thái: **người dùng duyệt 2026-12-08**, gồm cả #8 (hình đại diện vẽ sẵn) và #10 (huy hiệu sân, có sửa PRD). Hình minh họa: `2026-12-08-san-dang-choi-concepts.html` (cùng thư mục). Mọi tên và số liệu trong hình là ví dụ minh họa.

## 1. Vì sao giao diện hiện tại thấy phẳng

- **Một đơn vị cho mọi thứ.** Gần như mọi màn sau đăng nhập là ô trắng viền 1px chứa danh sách nhãn/giá trị. Trang kèo ở 360px là bảy hàng chữ cùng nhịp, rồi thẻ Host lặp lại đúng hình đó. Mắt không có điểm dừng nào ngoài nút vàng.
- **Chữ ký của thế giới dừng ở landing.** Vạch sân, đường bay chấm vàng và quả cầu chỉ có ở `/`. Sau đăng nhập chỉ còn dải header xanh. DESIGN.md cho phép vạch sân "làm cấu trúc, dùng tiết chế" trên màn Operate, nhưng chưa màn nào dùng.
- **Dữ kiện có sẵn nhưng không được vẽ.** Trình độ (6 bậc), độ tin cậy, số kèo đã chơi, số chỗ đều là chữ cùng cỡ. Ở thẻ Host, "Người mới" và "0 kèo" đọc như thiếu sót, trong khi đây là lời mời.
- **Mọi khoảnh khắc cùng một giọng.** "Bạn đã tham gia" (đích của cả hành trình) trông giống mọi thông báo khác. Trang trống (`/payments` khi chưa có gì: hơn nửa màn hình trống; Hoạt động chưa có kèo) chỉ có chữ.
- **Mọi người trông giống nhau.** Hình đại diện là hai chữ cái trên cùng một ô xanh, nên danh sách người chơi và người chờ duyệt khó phân biệt.
- **Phần đang tốt, cần giữ:** thứ tự dữ kiện, độ tương phản, câu chữ về tiền và về độ tin cậy, chỉ báo khi server xác nhận. Đề xuất không đụng vào những phần này.

## 2. Hướng concept

**Luận điểm:** sân cầu đã có sẵn ngôn ngữ của nó (vạch kẻ, lưới, quả cầu, bảng lật điểm). Làm giao diện sống động bằng cách vẽ chính những thứ đó ở đúng chỗ có dữ kiện hoặc đúng khoảnh khắc quan trọng, không thêm phong cách mới.

Bốn luật:
1. **Luật vẽ dữ kiện:** mỗi chi tiết trang trí trên màn Operate vẽ lại một dữ kiện API trả về hoặc một trạng thái server đã xác nhận. Chữ vẫn đứng cạnh, hình luôn `aria-hidden`.
2. **Tách chỉ có ba khoảnh khắc:** chào (trang trống, lần đầu), ăn điểm (thành công đã xác nhận), chờ (việc nằm ở người khác). Tách không xuất hiện trong danh sách, form, số tiền, lỗi, hủy kèo hay bị từ chối.
3. **Mỗi màn tối đa một chuyển động có chủ đích**, đi theo chuyển động chữ ký đã có (vạch kẻ, đường bay). Khi giảm chuyển động thì đứng yên.
4. **Không có màu theo bậc.** Hình và chữ phân biệt bậc trình độ; màu không xếp hạng ai. Vàng vẫn chỉ cho hành động, chỗ trống, kèo gợi ý và núi cầu.

Thành phần (xem `concepts.html`):
- **Tách**: quả cầu lông với đầu là núi cầu vàng, đai chỉ màu sân và váy lông vũ, dựng từ chính `ShuttleMark`. Tên lấy từ tiếng vợt chạm cầu. Là bản vẽ gốc, không dựa trên nhân vật có sẵn nào.
- **Phù hiệu trình độ**: nửa sân đúng tỉ lệ BWF, mỗi bậc kẻ thêm một đường. Mới chơi là biên sân và lưới (đã là một sân trọn vẹn), rồi lần lượt thêm vạch giao cầu ngắn, vạch giữa, vạch giao cầu dài, biên đánh đơn, và Thi đấu là cả sân hai bên lưới. Dưới 40px dùng **thước 6 ô** (các ô trong khoảng trình độ được tô).
- **Độ tin cậy**: bốn nhãn khác nhau về hình (nền đặc, viền đậm, viền mảnh, viền chấm) và biểu tượng, cộng một dải "đúng hẹn n/N kèo" tính từ `reliabilityScore` và `reliabilitySampleSize`. "Người mới" dùng viền chấm, như một sân đang kẻ.
- **Đã chơi**: bảng lật điểm của trọng tài cho `matchCount`.
- **Hình đại diện vẽ sẵn**: 8 đồ vật trên sân (vợt, quả cầu, lưới, ô giao cầu, đường cầu, cú đập, giày, bảng điểm). Không vẽ người, nên không phải đụng tới giới tính, màu da hay tuổi. Chữ cái đầu vẫn là mặc định.

## 3. Thay đổi theo thứ tự ưu tiên

(A) làm được trong PRD hiện tại · (B) cần sửa PRD · Cỡ: S nhỏ, M vừa, L lớn

| # | Thay đổi | Loại | Màn hình / thành phần | Cỡ |
|---|---|---|---|---|
| 1 | Phù hiệu trình độ và thước 6 ô | A | mới `components/players/level-insignia.tsx`; `player-summary.tsx`, `match-card.tsx` (dòng trình độ), `match-facts.tsx` (Trình độ), hồ sơ, hàng chờ duyệt trong `manage` | M |
| 2 | Tách ở trang trống và trang chờ | A | mới `components/app/mascot.tsx` (3 tư thế SVG); `activity/page.tsx` EmptyActivity, `/payments`, `/refunds`, `/notifications` khi trống; `join-panel.tsx` (đang chờ duyệt, đang giữ chỗ); trang thanh toán khi đã báo chuyển | M |
| 3 | Khoảnh khắc "Bạn đã tham gia": đường bay chấm đáp xuống dấu check, Tách nhảy một lần | A | `join-panel.tsx` Outcome joined; `DoneNotice` sau "Đăng kèo" và "Duyệt"; `transfer-confirmation.tsx` sau khi Host xác nhận | S |
| 4 | Nhãn độ tin cậy có hình, dải đúng hẹn | A | `player-summary.tsx` (RELIABILITY), hồ sơ công khai `players/[id]` | S |
| 5 | Bảng lật điểm cho "Đã chơi", kèm dòng mời khi bằng 0 trên hồ sơ của chính mình | A | `player-summary.tsx`, `profile/page.tsx` | S |
| 6 | Ô ghế trong huy hiệu "Còn n/m chỗ" | A | `SlotBadge` trong `match-card.tsx`, dải tham gia trên điện thoại | S |
| 7 | Đầu trang Hồ sơ trên dải sân (vạch kẻ làm khung, hình đại diện như miếng dán) | A | `profile/page.tsx`, `players/[id]` | M |
| 8 | Hình đại diện vẽ sẵn, lưu dưới dạng mã (`preset:vot`), không phải URL | A (PRD đã có hình đại diện tùy chọn) | backend `players` (kiểm tra `avatarUrl` theo danh sách cho phép, không cần migration vì đã có cột `avatar_url`), `openapi.json`, `profile-edit-form.tsx` (chọn hình), `PlayerAvatar` | M–L |
| 9 | Đường chấm/liền theo `skillConfidence` (NEW/DEVELOPING/ESTABLISHED) | A, tùy chọn | phù hiệu ở hồ sơ | S |
| 10 | Huy hiệu sân: Kèo đầu tiên, 10 kèo đúng hẹn, Bạn chơi mới, Host giữ kèo | **B** | sửa PRD mục 10 và AGENTS.md; dữ liệu từ tham gia, điểm danh và hủy; API mới; mục mới trên hồ sơ | L |

Nên làm trước: **#1, #2, #3**. Ba việc này thay đổi cảm giác ở thẻ kèo, thẻ người chơi, trang trống và đích của hành trình, mà không cần backend.

Luật cho B, nếu PRD được sửa: không bảng xếp hạng, không so sánh giữa người chơi; chỉ thưởng hành vi có lợi cho kèo (đúng hẹn, chơi ngoài nhóm quen, Host giữ kèo); huy hiệu chưa đạt dùng viền chấm và chữ "Chưa có" chứ không làm xám; trên hồ sơ công khai chỉ hiện khi người chơi bật.

## 4. Những gì sẽ thay đổi trong DESIGN.md

- **Components > Players:** thêm hình đại diện vẽ sẵn (8 mã, 36/56/80px, nền chỉ lấy từ court, court-deep, floor, ink, card); phù hiệu trình độ và thước 6 ô (khi nào dùng cái nào: từ 40px trở lên mới dùng phù hiệu); bốn nhãn độ tin cậy theo hình; bảng lật điểm.
- **Mục mới "Illustration: Tách":** cách dựng (từ `ShuttleMark`, nét mực 3px, nền phẳng), ba tư thế, kích thước tối đa 96px trên màn Operate, những chỗ được và không được xuất hiện.
- **Court and net (signature):** sửa câu "This is the one authored motion" thành: thêm một khoảnh khắc trên màn Operate, là thành công đã xác nhận (đường bay 700ms, nhảy 640ms một lần, cùng đường cong), tĩnh khi giảm chuyển động.
- **Shapes:** thêm ngoại lệ hình tròn cho minh họa: đầu Tách (núi cầu) và mặt vợt, bên cạnh cột lưới và núi cầu đã có.
- **Named rule mới "The Drawn Fact Rule"**, nội dung như luật 1 ở mục 2.
- **Colors:** ghi rõ "không có màu theo bậc trình độ". Vàng trên đầu Tách nằm trong quy định sẵn có (núi cầu của quả cầu được vẽ).
- **Don'ts:** giữ "không giống app gamification (huy hiệu, bảng xếp hạng)" cho tới khi PRD được sửa; nếu sửa, đổi thành "không bảng xếp hạng, không so sánh người chơi".

## 5. Rủi ro

**Khả năng tiếp cận**
- Mọi hình là `aria-hidden` và chữ mang nghĩa, nên trình đọc màn hình đọc giống hệt hiện tại.
- Tương phản đã đo theo token: vạch trắng trên court 8,1:1; court trên nền trắng 8,1:1; viền ô trống (`input`) 3,9:1 trên trắng và 3,4:1 trên floor; vàng trên court 4,9:1 (đồ họa).
- Thước 6 ô và dải đúng hẹn khá nhỏ (10×8px). Chúng chỉ nhắc lại chữ đứng cạnh, không phải thông tin duy nhất.
- Phân biệt bằng tô đặc và chỉ viền, không bằng màu, nên an toàn với người mù màu.
- Chuyển động tôn trọng `prefers-reduced-motion`. Tách không bao giờ nhận focus và không chen vào thứ tự focus đã có (focus vẫn chuyển tới kết quả).

**Giọng điệu**
- Không ăn mừng khi người chơi mới chỉ báo đã chuyển khoản; chỉ ăn mừng khi Host đã xác nhận.
- Không dùng Tách khi có lỗi, hủy kèo, hủy muộn, bị từ chối hay bị mời ra.
- Phù hiệu phải luôn kèm "Tự đánh giá" để không bị hiểu là xếp hạng đã kiểm chứng.

**Hiệu năng**
- Chỉ dùng SVG nội tuyến, dưới 3KB mỗi hình, không ảnh, không thư viện mới.
- Đặt `width` và `height` cố định để không gây CLS.
- Không chạy chuyển động trong danh sách. Phù hiệu dùng `<symbol>` để thẻ kèo không nhân bản path.

**Phạm vi**
- #1, #4, #5, #6 sửa các thành phần dùng chung (`player-summary`, `match-card`) mà một phiên khác đang làm `src/web`, nên cần hẹn thời điểm.
- Giữ nguyên câu chữ để E2E Playwright (chọn phần tử theo chữ) không vỡ.
- #8 đụng backend và OpenAPI (`openapi_test.go` sẽ báo lệch).
- #10 mâu thuẫn trực tiếp với PRD và AGENTS.md, nên cần quyết định sản phẩm trước khi thiết kế tiếp. Có rủi ro người chơi "cày" huy hiệu.

**Thương hiệu và nguồn gốc**
- Linh vật có thể làm app trông trẻ con. Giới hạn ba khoảnh khắc và kích thước tối đa 96px để giữ chất "phong trào người lớn".
- Tên "Tách" và hình vẽ chưa được tra cứu nhãn hiệu.

## 6. Quyết định khi duyệt (2026-12-08)

Người dùng chọn làm cả mười mục. PRD, `docs/specs/DECISIONS.md` (D-26, D-27), AGENTS.md và PRODUCT.md được sửa cùng lúc.

### Hình đại diện vẽ sẵn (D-27)
- `avatarUrl` chỉ nhận `null` hoặc một trong tám mã `preset:racket`, `preset:shuttle`, `preset:net`, `preset:service-box`, `preset:flight`, `preset:smash`, `preset:shoe`, `preset:scoreboard`. Mọi giá trị khác bị từ chối (`validation_failed`). Không có ảnh tải lên.
- Hồ sơ công khai (`PublicPlayer`) có thêm `avatar` (mã hoặc `null`), để người khác thấy cùng hình. Chữ cái đầu vẫn là mặc định.

### Huy hiệu sân (D-26)
Bốn huy hiệu, tính từ dữ liệu đã có. Đạt rồi thì giữ, vì mọi điều kiện chỉ tăng:

| Mã | Tên | Điều kiện | Tiến độ |
|---|---|---|---|
| `FIRST_MATCH` | Kèo đầu tiên | Có mặt (CHECKED_IN/COMPLETED) ở ít nhất 1 kèo | n/1 |
| `PRESENT_10` | Có mặt 10 kèo | Có mặt ở 10 kèo khác nhau | n/10 |
| `NEW_PARTNERS` | Bạn chơi mới | Cùng có mặt với 10 người chơi khác nhau, tính trên mọi kèo đã có mặt | n/10 |
| `STEADY_HOST` | Host giữ kèo | Tổ chức 5 kèo đã diễn ra tới khi hoàn tất (COMPLETED) | n/5 |

- Ngày đạt là thời điểm kèo đủ điều kiện kết thúc, không phải lúc đọc.
- Không điểm thưởng, không bảng xếp hạng, không chuỗi ngày, không so sánh giữa người chơi. Không thông báo khi đạt huy hiệu.
- Chủ hồ sơ thấy cả bốn (đã đạt và chưa đạt, kèm tiến độ). Người khác chỉ thấy huy hiệu đã đạt, và chỉ khi chủ hồ sơ bật "Hiện huy hiệu trên hồ sơ công khai" (mặc định tắt).
- Huy hiệu chưa đạt dùng viền chấm và chữ "Chưa có", không làm xám.
- Sửa điểm danh qua case (D-18) được tính lại ở lần đọc sau. Đây là ngoại lệ duy nhất làm huy hiệu mất đi; chấp nhận vì dữ liệu gốc đã được Admin sửa.
