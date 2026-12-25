# Ghi chú kỹ thuật

Quyết định nền: ADR-024 (`docs/ARCHITECTURE_DECISIONS.md`) và D-30 (`docs/specs/DECISIONS.md`).

## Các lớp

| Thư mục | Việc | Được phép dùng |
|---|---|---|
| `src/sim` | Sân, quả cầu, luật, di chuyển, chạm vợt, trận đấu, máy | Chỉ TypeScript thuần. ESLint cấm `three`, `window`, `document` ở đây |
| `src/input` | Bàn phím và cảm ứng → `PlayerInput` | DOM |
| `src/render` | Vẽ một `World` bằng Three.js | `sim`, `three` |
| `src/ui` | Bảng điểm, màn hình, câu chữ | DOM |
| `src/audio` | Âm thanh tổng hợp bằng Web Audio | Web Audio |
| `src/app` | Vòng lặp bước cố định và ghép mọi thứ lại | tất cả |

Mô phỏng chạy 120 bước mỗi giây, tách khỏi tốc độ khung hình (`app/loop.ts`). Một khoảng trễ dài bị cắt ở 8 bước, phần còn lại bỏ đi, nên trận đấu không tua nhanh sau khi tab bị ẩn.

Đường vào duy nhất của một trận là `stepWorld(world, { A: PlayerInput, B: PlayerInput })`. Người chơi và máy dùng chung kiểu `PlayerInput`, nên máy không có lối tắt nào, và hai máy đấu hết một trận ngay trong kiểm thử (`tests/match.test.ts`).

Trục: x ngang sân, y lên trên, z dọc sân, lưới ở z = 0. `End` là nửa sân (+1: z > 0). Trong `PlayerInput`, `forward` luôn hướng về lưới và `right` là bên phải của chính người đó.

## Quả cầu

- Lực cản tỉ lệ bình phương vận tốc, vận tốc rơi tới hạn 6,8 m/s (`sim/shuttle.ts`). Đây là thứ làm đường bay ra chất cầu lông: rời vợt rất nhanh, hãm mạnh, rơi gần thẳng đứng.
- Bước tích phân áp lực cản theo dạng ẩn (`v / (1 + k·|v|·dt)`), ổn định cả với cú đập.
- `sim/ballistics.ts` chỉ chọn vận tốc ban đầu. Ba kiểu: góc cố định, giải vận tốc (cú cao); cung thấp nhất còn qua mép lưới (cú nhẹ); vận tốc tối đa, giải góc, tự bớt lực nếu vướng lưới (cú mạnh). Sau đó chỉ `stepShuttle` di chuyển quả cầu.
- Dự đoán đường bay chạy lại đúng bước vật lý đó, nên dự đoán lúc vợt chạm cầu là chính xác. Vòng vàng trên sân và máy đều đọc từ đây.

## Vợt chạm cầu

Cú vung có một thời điểm vợt đi qua (`hitAt`, sau khi bấm 0,10–0,19 giây tùy nút). Lúc đó:

1. Cầu phải đang bay, ở nửa sân của mình, và do bên kia đánh sang.
2. Cầu phải nằm trong tầm với quanh "điểm đẹp" của kiểu vung (trên đầu, ngang người, dưới thấp). Ngoài tầm là hụt, quả cầu không bị đụng tới.
3. Nhịp đánh = `hitAt` trừ thời điểm cầu đi gần điểm đẹp nhất. Chuẩn: lệch ≤ 0,05 giây và cầu qua cách điểm đẹp ≤ 0,35 m. Tốt: ≤ 0,12 giây và ≤ 0,7 m. Còn lại là Sớm hoặc Trễ.

Vòng vàng trên sân đầy lên và nở rộng khi `swingWouldReach` trả lời "có": hàm này đọc quả cầu trước một nhịp vung và dùng đúng phép thử tầm với ở bước 2, nên tín hiệu không hứa một cú mà trận đấu sẽ tính là hụt. Nó coi như người chơi đứng yên trong lúc vung.

Vợt gặp cầu ở đúng chỗ cầu đang ở, và hình vẽ đặt đầu vợt tại điểm đó. Nhịp đánh quyết định độ tản của điểm rơi và lực; cú Sớm/Trễ không được kiểm tra có qua lưới hay không.

## Máy

Máy chỉ đọc một cú đánh sau độ trễ phản xạ, đoán điểm rơi có sai số (sai số nhỏ dần khi cầu tới gần), chọn điểm đón sớm nhất nó chạy kịp, và bấm nút với sai số thời gian. Dễ và Vừa khác nhau ở năm con số trong `AI` (`sim/ai.ts`).

## Điều chỉnh cảm giác

Những con số nên thử trước khi sửa mã: `MOVE` (tốc độ, gia tốc), `WINDUP`, `REACH`, `GRADE_WINDOW`, `SPREAD`, `SHOTS` (độ sâu, góc, lực từng cú), `AI`.

## Hướng thiết kế giao diện

Giao diện game là một thế giới riêng, không dùng `DESIGN.md` của ứng dụng tìm kèo: bảng điểm lật tay và biển hiệu sơn tay. Ba màu: xanh mực `#14261f`, giấy kem `#f4ecd6`, vàng núm cầu `#f2c230`. Hai phông dùng chung với sản phẩm: Barlow Condensed (tiêu đề, số) và Be Vietnam Pro (chữ thường). Vàng dành cho hành động chính và người đang giao cầu.

## Giới hạn đã biết ở Đợt 1a

- Người và sân là hình khối tạm. Cánh tay và vợt là một thanh thẳng; bước chân chưa được vẽ.
- Cú phông cao vượt mép trên màn hình trong chốc lát; bóng và vòng vàng vẫn trong khung.
- Cảm giác điều khiển chưa có người thật thử. Hiệu năng chưa đo trên điện thoại thật.
- Chưa phục vụ dưới `/san-nha/` của web; việc đó thuộc Đợt 1b.
