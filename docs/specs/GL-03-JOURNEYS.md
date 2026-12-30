# GL-03 — Hành trình đầu cuối và phối hợp liên module

Trạng thái: PO APPROVED 1.0. Nguồn D-01–D-25, sửa theo D-33.
Mục tiêu: khép kín vòng khám phá → tham gia → chơi → đánh giá → đề xuất.
Actor: Player, Host, Admin, Court Manager. Không có cổng thanh toán hoặc hệ thống booking trong hành trình MVP.

## Luồng chính

| Hành trình | Tiền điều kiện | Các bước | Hậu điều kiện |
| --- | --- | --- | --- |
| Người chơi mới | Có email, đủ 18 | Đăng ký → xác minh email → hoàn tất hồ sơ → khám phá | Có quyền yêu cầu tham gia, chưa có quyền công bố |
| Xin quyền tổ chức | Player đủ điều kiện | Nộp yêu cầu → Admin review → chấp thuận/từ chối có lý do | Quyền tổ chức độc lập với kèo |
| Công bố kèo | Quyền tổ chức hiệu lực | Host đặt sân ngoài app → chọn sân → thông tin/phí/điều kiện → xác nhận có sân → công bố | Kèo có thể được tìm thấy |
| Tham gia kèo | Kèo mở, đủ điều kiện | Gửi yêu cầu → thấy liên hệ Host → hai bên tự trao đổi, kể cả tiền → Host duyệt → xét lại suất/lịch → xác nhận | Lượt tham gia chính thức; hệ thống không ghi gì về tiền |
| Chơi và đánh giá | Lượt hợp lệ | Nhắc lịch → Host điểm danh → hoàn thành → người đủ điều kiện đánh giá | Tín hiệu cho Players/Recommendations |
| Hủy | Có lượt liên quan | Ghi lý do → quyết định hủy → giải phóng suất/lịch → thông báo | Tiền đã trả, nếu có, do hai bên tự giải quyết; liên hệ Host còn xem được khi Host hủy kèo |

## Quy tắc

- **GL03-BR01 [CHỐT D-02/D-03]:** hoàn tất onboarding không tự cấp quyền tổ chức.
- **GL03-BR02 [CHỐT PRD E07]:** kiểm lại eligibility/sức chứa tại thời điểm xác nhận, không chỉ lúc xem kèo.
- **GL03-BR03 [CHỐT D-33]:** gửi yêu cầu không giữ suất; chỉ Host duyệt mới cấp suất.
- **GL03-BR04 [CHỐT D-33]:** không bước nào của hành trình ghi nhận hoặc phụ thuộc vào tiền.
- **GL03-BR05 [CHỐT ADR]:** retry cùng thao tác không tạo thêm lượt/thông báo.
- **GL03-BR06 [CHỐT D-20/D-25]:** notification/email lỗi không đảo kết quả nghiệp vụ; dùng sự kiện đã được owner xác nhận.

## Ngoại lệ bắt buộc

| Tình huống | Xử lý/phân công |
| --- | --- |
| Hai người tranh suất cuối | Matches chỉ cho một xác nhận hợp lệ; người còn lại nhận lý do hết suất |
| Host không trả lời yêu cầu | Lượt giữ REQUESTED, không chiếm suất; người chơi rút được bất cứ lúc nào trước giờ chơi |
| Bất đồng về tiền | Hai bên tự giải quyết; có thể báo cáo hành vi qua Moderation, Admin không phân xử khoản tiền |
| Sai sân/đổi giờ | Nếu đã có JOINED, Host hủy và tạo kèo mới |
| Khiếu nại no-show | Moderation xử lý; Matches sửa có lịch sử; Players tính lại tín hiệu |
| Sự kiện nhận lại nhiều lần | Consumer nhận diện kết quả đã xử lý; không đếm đôi |

## Trạng thái, dữ liệu và quyền

Kèo và lượt tham gia có vòng đời độc lập ở Matches; không có trạng thái hay cờ “đã thanh toán”.
Hành trình liên kết account, match, participation và case bằng tham chiếu nghiệp vụ.
Quyền theo GL-02; dữ liệu chi tiết GL-06; không thiết kế API wire format ở đây.

## Tiêu chí nghiệm thu

- **GL03-AC01:** Given Player đã onboarding; When chưa duyệt tổ chức; Then vẫn chỉ được xin quyền, không công bố (BR01).
- **GL03-AC02:** Given suất cuối; When hai lượt hợp lệ xác nhận đồng thời; Then chỉ một lượt giữ suất, sức chứa không vượt (BR02).
- **GL03-AC03:** Given kèo có phí; When người chơi gửi yêu cầu và Host duyệt; Then lượt là JOINED mà không qua bước tiền nào (BR03–04).
- **GL03-AC04:** Given xác nhận tham gia thành công; When email thất bại hoặc sự kiện lặp; Then lượt không bị hủy/nhân đôi (BR05–06).

## Quyết định áp dụng

D-12, D-15, D-18–D-21 và D-33 đóng các nhánh tham gia và vận hành. Luồng liên module này là baseline kiểm thử E2E.
