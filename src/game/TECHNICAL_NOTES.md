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
- Dự đoán đường bay chạy lại đúng bước vật lý đó. Trong mỗi bước, quả cầu di chuyển trước rồi mới tới lượt người chơi, nên `shuttleAt(w, w.time)` và vị trí thật của quả cầu là một (lệch vài milimét do đường bay lưu theo mẫu). Cú vung, vòng vàng trên sân và máy đều đọc từ đây.

## Vợt chạm cầu

Cú vung có một thời điểm vợt đi qua (`hitAt`, sau khi bấm 0,10–0,19 giây tùy nút). Lúc đó:

1. Cầu phải đang bay, ở nửa sân của mình, và do bên kia đánh sang.
2. Cầu phải nằm trong tầm với quanh "điểm đẹp" của kiểu vung (trên đầu, ngang người, dưới thấp). Ngoài tầm là hụt, quả cầu không bị đụng tới.
3. Nhịp đánh = `hitAt` trừ thời điểm cầu đi gần điểm đẹp nhất. Chuẩn: lệch ≤ 0,05 giây và cầu qua cách điểm đẹp ≤ 0,35 m. Tốt: ≤ 0,12 giây và ≤ 0,7 m. Còn lại là Sớm hoặc Trễ.

Vòng vàng trên sân đầy lên và nở rộng khi `anySwingWouldReach` trả lời "có", tức là khi **cả bốn nút** đều sẽ chạm cầu. `swingWouldReach` tính cho từng nút: nút bấm lúc này được nhận ở bước kế, vợt đi qua sau đúng thời gian vung của nút đó, và phép thử tầm với là phép thử ở bước 2. Kiểm thử so từng bước của một đường cầu với kết quả thật của cú bấm. Hàm coi như người chơi đứng yên trong lúc vung; người còn đang chạy có thể trượt ra khỏi tầm.

Cú Chuẩn và Tốt được ngắm cách vạch ít nhất 0,4 m và không gần hơn khoảng 2,2 lần độ tản của chính nó, nên một cú game gọi là "Tốt" chỉ ra ngoài vài lần trong một trăm. Cú giao còn có thêm vạch giao cầu ngắn phía trước.

Vợt gặp cầu ở đúng chỗ cầu đang ở, và hình vẽ đặt đầu vợt tại điểm đó. Nhịp đánh quyết định độ tản của điểm rơi và lực; cú Sớm/Trễ không được kiểm tra có qua lưới hay không.

## Máy

Máy chỉ đọc một cú đánh sau độ trễ phản xạ, đoán điểm rơi có sai số (sai số nhỏ dần khi cầu tới gần), chọn điểm đón sớm nhất nó chạy kịp, và bấm nút với sai số thời gian. Dễ và Vừa khác nhau ở sáu con số trong `AI` (`sim/ai.ts`).

## Điều chỉnh cảm giác

Những con số nên thử trước khi sửa mã: `MOVE` (tốc độ, gia tốc), `WINDUP`, `REACH`, `GRADE_WINDOW`, `SPREAD`, `SHOTS` (độ sâu, góc, lực từng cú), `AI`.

## Hướng thiết kế giao diện

Giao diện game là một thế giới riêng, không dùng `DESIGN.md` của ứng dụng tìm kèo: bảng điểm lật tay và biển hiệu sơn tay. Ba màu: xanh mực `#14261f`, giấy kem `#f4ecd6`, vàng núm cầu `#f2c230`. Hai phông dùng chung với sản phẩm: Barlow Condensed (tiêu đề, số) và Be Vietnam Pro (chữ thường). Vàng dành cho hành động chính và người đang giao cầu.

## Lưu trên máy người chơi

Hai khóa `localStorage`, đều là tùy chọn, không phải điểm số: `sannha.guideSeen` (đã xem hướng dẫn) và `sannha.muted` (tắt tiếng).

## Khác với bản thiết kế

Mục 5.5 của thiết kế tả đầu vợt là một khối cầu quét theo cung vung và chỉ tính chạm khi cung đó cắt đường cầu. Mã làm gọn hơn: tới thời điểm vợt đi qua, cầu nằm trong tầm với quanh "điểm đẹp" thì là chạm, và đường vung (`sim/swing.ts`) được dựng đi qua đúng điểm đó. Vì game vốn tự chọn cung vung đi qua quả cầu khi người chơi đứng trong tầm, hai cách cho cùng kết quả với người chơi; cách này ít chỗ sai hơn.

## Giới hạn đã biết ở Đợt 1a

- Người và sân là hình khối tạm. Cánh tay và vợt là một thanh thẳng; bước chân chưa được vẽ.
- Cú phông cao vượt mép trên màn hình trong chốc lát; bóng và vòng vàng vẫn trong khung.
- Cảm giác điều khiển chưa có người thật thử. Hiệu năng chưa đo trên điện thoại thật.
- Chưa phục vụ dưới `/san-nha/` của web; việc đó thuộc Đợt 1b.
