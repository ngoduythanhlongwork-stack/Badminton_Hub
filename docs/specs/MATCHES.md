# Matches — MA-01 đến MA-11

PO APPROVED 1.0, sửa theo D-33 (2026-12-28) — Nguồn PRD E05–E11; D-03–D-05, D-12, D-15, D-18, D-25, D-33.
Mục tiêu: một suất hợp lệ, đúng lịch, đủ điều kiện và có thể vận hành/đối soát.
Actor: Player, Host của kèo, Admin có case. Tiền điều kiện công bố theo GL-02; hậu điều kiện mọi lượt/capacity/lịch nhất quán.
Không đặt hộ, waitlist, QR hoặc giải đấu trong MVP.

## Luồng theo spec

| Spec | Luồng chính | Ngoại lệ cần xử lý |
| --- | --- | --- |
| MA-01 Tạo/công bố | Nháp → sân đã xác nhận ngoài app → thời gian/format/level/capacity/phí/liên hệ/rules → kiểm quyền → công bố | Không đủ quyền/thiếu sân/thời gian quá khứ giữ nháp |
| MA-02 Khám phá | Nearby/vùng → lọc thời gian/skill/format/phí → card → detail | Không có GPS dùng vùng; không kết quả cho đổi bộ lọc |
| MA-03 Eligibility | Kèo mở/tương lai → tài khoản/hồ sơ → chặn → level/trust → lịch → suất | Mismatch skill có thể chuyển request nếu Host cho phép; không override trùng lịch/sức chứa |
| MA-04 Tham gia | Request (mặc định) hoặc instant → người chơi thấy liên hệ Host → hai bên tự trao đổi → Host duyệt → kiểm lại → JOINED | Bị từ chối không giữ suất; trạng thái chờ phải hiển thị rõ |
| MA-05 Suất | Suất chỉ được cấp khi JOINED; request không giữ chỗ | Duyệt nhiều người cùng lúc phải xét suất tại thời điểm cam kết |
| MA-06 Host quản lý | Nhận thông báo có request → xem request/confirmed → duyệt/từ chối/loại có lý do | Lý do hiển thị cho người chơi; tiền do hai bên tự giải quyết (D-33) |
| MA-07 Hủy/thay đổi | Ghi người/lý do/time/policy → rút/hủy → xử lý suất/lịch/thông báo | Khi có JOINED áp hạn chế thay đổi D-15; không âm thầm đổi thỏa thuận |
| MA-08 Điểm danh | Host xác nhận có mặt/no-show trong cửa sổ → người chơi được biết → khiếu nại/sửa sai | Chưa check-in không tự no-show; sửa sau đóng qua case |
| MA-09 Vòng đời | Đến giờ bắt đầu → kết thúc → Host chốt attendance → hoàn thành | Sau end+24h tự hoàn thành; attendance chưa kết luận giữ UNKNOWN theo D-18 |
| MA-10 Đánh giá | Người đủ điều kiện chọn chất lượng 1–5/Host 1–5/tags/skill feedback → gửi | Không tự đánh giá bản thân/kèo hủy; NO_SHOW/UNKNOWN không được review |
| MA-11 Hoạt động | Upcoming/Hosted/History theo chủ tài khoản | Không hiển thị trạng thái tiền |

## Vòng đời nghiệp vụ đã duyệt và guard

| Đối tượng | Từ → đến | Trigger/guard |
| --- | --- | --- |
| Kèo | DRAFT → OPEN | Host đạt D-03; dữ liệu/sân hợp lệ |
| Kèo | OPEN ↔ FULL | Không còn suất có thể cấp ↔ suất được giải phóng trước cutoff |
| Kèo | OPEN/FULL → IN_PROGRESS | Khi đến giờ bắt đầu; cutoff thời gian chặn join dù trạng thái chưa cập nhật |
| Kèo | IN_PROGRESS → COMPLETED | Host kết thúc hợp lệ hoặc hệ thống kết thúc tại end+24h theo D-18 |
| Kèo | DRAFT/OPEN/FULL → CANCELLED | Host/Admin được phép, có lý do |
| Kèo | IN_PROGRESS → CANCELLED | Chỉ Admin qua case; Host kết thúc sớm bằng COMPLETED và ghi lý do |
| Lượt | REQUESTED → JOINED/REJECTED/CANCELLED | Host duyệt (xét lại lịch/suất) / từ chối / người chơi rút |
| Lượt | JOINED → CHECKED_IN/NO_SHOW/CANCELLED/REMOVED | Attendance hoặc hủy/loại theo quyền |
| Lượt | CHECKED_IN → COMPLETED | Kèo hoàn thành; NO_SHOW giữ kết quả riêng |

Đây là các outcome nghiệp vụ đã duyệt, không bắt buộc tên enum vật lý.
REQUESTED không giữ chỗ và không giữ lịch. Duyệt khi đã hết suất hoặc trùng lịch phải trả lý do. Không có hold hay trạng thái chờ thanh toán (D-33).

## Quy tắc

- **MA-BR01 [CHỐT D-03/D-05]:** chỉ công bố khi quyền hiệu lực và Host xác nhận sân ngoài app.
- **MA-BR02 [CHỐT PRD E07]:** không nhận trùng lượt có hiệu lực; kiểm khoảng giao nhau existingStart < newEnd AND existingEnd > newStart; giờ liền kề không trùng.
- **MA-BR03 [CHỐT D-33]:** occupied = lượt JOINED/CHECKED_IN chưa rút/loại; occupied <= capacity. NO_SHOW trả lại suất, nên đổi "Vắng" thành "Có mặt" bị từ chối nếu suất đã có người khác hoặc người đó đã nhận kèo trùng giờ. Kèo đã hủy không nhận điểm danh.
- **MA-BR04 [CHỐT D-12]:** Host chỉ chiếm suất nếu khai có chơi, tạo lượt tương ứng; không đồng nhất Host với participant. Host không tự đánh giá mình.
- **MA-BR05 [CHỐT D-33]:** Host duyệt chỉ chuyển JOINED nếu kèo còn nhận, còn suất và lịch/quyền còn hợp lệ. Không trạng thái nào phụ thuộc vào tiền.
- **MA-BR06 [CHỐT D-15]:** không giảm capacity dưới occupied; khi có JOINED cấm đổi venue, start/end, format, phí; Host phải hủy và tạo kèo mới. Mô tả, tăng capacity và liên hệ (D-33) sửa được.
- **MA-BR07 [CHỐT PRD E09]:** Host xác nhận no-show, không tự gán do thiếu check-in.
- **MA-BR08 [CHỐT D-18]:** một CHECKED_IN/COMPLETED participant có một đánh giá/kèo/đích trong 7 ngày từ match `completedAt`; sửa qua case có lịch sử; không tự rate.
- **MA-BR09 [CHỐT ADR]:** retry join/hủy/điểm danh không tạo thêm kết quả; phiên bản sửa phải phân biệt với request gửi lặp.
- **MA-BR10 [CHỐT D-15/D-33]:** hủy hết hiệu lực suất/lịch ngay; không phát sinh kết quả hoàn tiền trong hệ thống.
- **MA-BR11 [CHỐT D-33]:** phí là thông tin Host công bố (số nguyên VND, >= 0). Nơi nào hiện phí trước khi tham gia phải nói trả trực tiếp cho Host và Badminton Hub không giữ hay xác nhận tiền.
- **MA-BR12 [CHỐT D-33]:** liên hệ Host chỉ trả cho Host và người có lượt REQUESTED (trước giờ chơi), JOINED, CHECKED_IN, COMPLETED, NO_SHOW, UNKNOWN, hoặc CANCELLED do Host hủy kèo; ẩn sau end+7 ngày, xóa sau end+30 ngày. Danh sách, tìm kiếm, gợi ý, log và thông báo không mang liên hệ. Tối đa 20 yêu cầu/tài khoản/24 giờ.

## Bảng quyết định tham gia

| Điều kiện | Kết quả |
| --- | --- |
| Kèo quá giờ/đóng/hủy, khóa, bị chặn theo policy, trùng lịch | Không cấp suất |
| Sai skill nhưng cho request | Chờ duyệt; không chiếm suất |
| Approval Required, chưa duyệt | REQUESTED; thấy liên hệ Host, chưa có suất |
| Đã đủ điều kiện, instant hoặc được duyệt, còn suất | JOINED, dù kèo có phí hay không |
| Quá 20 yêu cầu trong 24 giờ | Từ chối, nói rõ thử lại sau |
| Request lặp khi đã REQUESTED/JOINED | Trả kết quả hiện hữu, không cấp suất thứ hai |

## Dữ liệu và phối hợp

Kèo cần title/description, Host, venue/court context, UTC start/end + IANA timezone,
format/style, level min/max, capacity, phí, liên hệ Host, joinMode, rules,
venue confirmation actor/time, lifecycle và lịch sử thay đổi.
Lượt cần Player, kèo, eligibility snapshot/lý do, quyết định Host, thời điểm,
attendance và revision. Capacity nguyên dương; end > start; minLevel <= maxLevel.

Identity/Players cấp điều kiện; Venues cấp thông tin;
Notifications và Communication nhận kết quả có phiên bản. Moderation quản lý case.
Liên hệ Host không xuất trên match card. Quyền GL-02.

## Ví dụ và tiêu chí nghiệm thu

- **MA-AC01:** Given còn một suất; When A/B cùng join; Then tối đa một JOINED, người còn lại biết hết suất (BR02–03).
- **MA-AC02:** Given có lịch 18–20h; When join 19–21h; Then từ chối; join 20–22h không bị chặn vì overlap (BR02).
- **MA-AC03:** Given kèo có phí, vào ngay; When người đủ điều kiện tham gia; Then JOINED ngay, không có bước thanh toán (BR05/11).
- **MA-AC04:** Given Host không chơi; When công bố capacity 8; Then có 8 suất Player; Host chơi thì còn 7 (BR04).
- **MA-AC05:** Given kèo có 6 occupied; When Host giảm capacity xuống 5; Then từ chối (BR06).
- **MA-AC06:** Given chưa check-in; When đến end+24h; Then attendance là UNKNOWN, không tự no-show và kèo vẫn có thể COMPLETED (BR07/D-18).
- **MA-AC07:** Given Player đã đánh giá; When gửi lặp; Then một đánh giá hiệu lực, không đánh giá chính mình (BR08–09).
- **MA-AC08:** Given lượt đã hủy; When người khác join; Then suất được cấp ngay (BR10).
- **MA-AC09:** Given quyền thu hồi; When Host công bố; Then từ chối dù draft hợp lệ (BR01).
- **MA-AC10:** Given còn một suất và hai request; When Host duyệt cả hai; Then lượt thứ hai bị từ chối vì hết suất (BR05).
- **MA-AC11:** Given khách hoặc người chưa gửi yêu cầu; When xem kèo; Then không có liên hệ Host trong phản hồi (BR12).
- **MA-AC12:** Given đã gửi yêu cầu; When xem kèo; Then thấy liên hệ; When bị từ chối hoặc tự rút; Then không còn thấy (BR12).
- **MA-AC13:** Given người chơi đã JOINED; When Host hủy kèo; Then vẫn thấy liên hệ tới end+7 ngày để tự giải quyết tiền (BR12).
- **MA-AC14:** Given đã gửi 20 yêu cầu trong 24 giờ; When gửi thêm; Then từ chối, không lộ liên hệ (BR12).

## Quyết định áp dụng

D-12, D-15 và D-18 đóng Host/capacity, hủy/thay đổi và attendance/review; D-33 bỏ hold, cọc và mọi trạng thái tiền.
Tên bảng/enum có thể khác nhưng phải giữ độc lập Match và Participation lifecycle.
