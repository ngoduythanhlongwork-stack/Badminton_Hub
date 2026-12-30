# HUYỀN THOẠI SÂN CẦU: báo cáo kiểm tra, Đợt 2b

Ngày 2026-12-30. Phạm vi: nút nào ra cú đó, nhảy đập không cần nút, hai nhân vật nữ, và việc đóng Đợt 2. Số đo khung hình nằm ở `PERFORMANCE_REPORT.md`.

## Kết luận

- **Nút nào ra cú đó: đạt.** Người chơi thử mù đánh 266 cú bằng ba nút Bỏ nhỏ, Ngang, Đập; không cú nào ra phông hay hất cầu. Nút Phông ra phông hoặc hất cầu 93 trên 93 lần.
- **Nhảy đập: đạt.** 69 lần bấm Đập với cầu cao từ 2,7 m: 68 lần nhân vật bật nhảy và cả 68 đều trúng cầu.
- **Hai nhân vật nữ: đạt.** Chọn được cả sáu nhân vật ở ba cỡ màn hình; hai người dễ phân biệt trên sân.
- **Ba lỗi tìm ra trong lúc chơi thử đã được sửa sau đó**, nhưng **chưa ai chơi thử lại sau khi sửa**: bỏ nhỏ bấm trễ rúc lưới quá nửa số lần, vài cú đánh ngang từ cuối sân còn vồng, nút "Vào trận" nằm dưới mép màn hình.
- **Câu "bấm bỏ nhỏ mà lại phông" của chủ dự án không tái hiện được đúng nguyên văn.** Thứ gần nhất tìm ra là cú bỏ nhỏ bấm trễ (xem dưới). Cần chủ dự án chơi lại để xác nhận.

## Kiểm tra tự động

Chạy trên mã cuối cùng của nhánh `game/auto-strokes`:

| Kiểm tra | Kết quả |
|---|---|
| `npx tsc --noEmit` (game) | đạt |
| `npx eslint . --max-warnings=0` (game) | đạt |
| `npx vitest run` (game) | 400 đạt trên 400, 25 tệp |
| `npx playwright test --workers=1` (game) | 14 đạt, 6 bỏ qua có chủ đích (kịch bản bàn phím không chạy ở khung điện thoại, kịch bản cảm ứng không chạy ở khung máy tính) |
| `npm run lint`, `npm run typecheck` (web) | đạt |
| `npm run build` (web, có dựng lại và chép game) | đạt |

Phần backend không đổi trong nhánh này và không được chạy lại.

Kiểm thử mới của đợt: mọi cú đánh ngang trên lưới điểm (7 độ cao × 9 khoảng cách tới lưới × 2 vị trí ngang × 9 hướng bấm) đều qua lưới, rơi trong sân và không vồng; cú nhẹ được đường thấp nhất còn qua lưới; ai nhảy và khi nào; cú nhảy được gì và mất gì; vòng báo bấm biết về cú nhảy; phần lớn cú bỏ nhỏ lệch nhịp vẫn qua lưới; chọn Út Mai trên máy tính và trên điện thoại rồi vào trận (trình duyệt thật). Hai kiểm thử trong số đó đã được thử bằng cách cố tình làm hỏng mã (bỏ cú nhảy khỏi phép tính vòng báo; trả về đường bay cao hơn cho cú nhẹ) và đều báo đỏ.

## Soát mã

Một agent soát mã độc lập đọc toàn bộ thay đổi trước lần chơi thử. Việc nó tìm ra và cách xử lý:

| Tìm ra | Xử lý |
|---|---|
| Cú đánh ngang thấp sát lưới rúc lưới hoặc thành hất cầu (kiểm thử cũ dừng ở 1,2 m cách lưới) | Sửa: điểm rơi ngắn dần theo độ dốc phải leo; kiểm thử mở tới 0,35 m. Còn lại: sát lưới hơn 0,25 m vẫn vọt lên, ghi ở giới hạn đã biết |
| Cú đánh ngang từ cuối sân chỉ thấp khi đánh thẳng, không bấm hướng | Sửa: giới hạn quãng bay 10,8 m; kiểm thử mở tới vạch cuối sân với mọi hướng bấm |
| Phần tính đường bay của cú đánh ngang đắt gấp sáu | Viết lại; cú nhẹ nhân tiện nhanh gấp đôi với kết quả y hệt (xem báo cáo hiệu năng) |
| Không kiểm thử nào bắt được việc vòng báo bấm quên cú nhảy | Thêm khẳng định; đã thử bằng cách làm hỏng mã |
| Từ cuối sân cú đánh ngang nhanh hơn cú đập | Sửa: lực tối đa của cú đánh ngang 44 m/s, dưới 46 m/s của cú đập |
| Một dòng chỉnh hình nhân vật không có kiểm thử và không cần | Gỡ bỏ |
| Năm chỗ tài liệu nói khác mã | Sửa |

Không tìm ra: chỗ nào vòng báo bấm và cú đánh thật bất đồng về cú nhảy; chỗ gọi nào bị sót; vòng lặp nào không dừng (khoảng 9.700 lần tính, không lần nào treo hay ra số hỏng).

## Chơi thử mù lần hai

Một agent chưa từng thấy mã, chỉ được đọc `controls.md`, chơi qua trình duyệt thật trên card đồ họa thật bằng phím bấm và chạm thật, trễ phản xạ 0,20 đến 0,26 giây. 11 phiên, 359 cú đánh trong loạt và 106 cú giao. Hai phiên đầu chạy chậm vì mở bốn trình duyệt cùng lúc: tỉ số của hai phiên đó bị loại, số liệu cú đánh thì giữ.

### Mỗi nút ra gì

| Nút | Số cú trúng | Ra cú gì | Đỉnh đường bay | Rơi cách lưới |
|---|---|---|---|---|
| Phông | 93 | phông 35, hất cầu 58 | 4,0 đến 12,4 m | 3,3 đến 7,1 m |
| Bỏ nhỏ | 80 | bỏ nhỏ 65, bỏ nhỏ sát lưới 15 | 1,5 đến 3,1 m | 0,2 đến 2,6 m |
| Ngang | 56 | đánh ngang 56 | 1,4 đến 4,2 m | 2,5 đến 5,8 m |
| Đập | 130 | đập 96, đánh ngang 34 | 1,5 đến 3,3 m | 2,3 đến 6,2 m |

Luật 2 m của nút Đập đúng tuyệt đối: mọi cú chạm từ 2,05 m trở lên là đập, mọi cú từ 1,99 m trở xuống là đánh ngang. Giao cầu: Phông ra giao cao 66 trên 66, Bỏ nhỏ ra giao ngắn 36 trên 36.

Ba cú mà người chơi sẽ thấy "sai cú":

1. Bỏ nhỏ sát lưới bấm trễ, cầu cao 0,17 m: vọt lên 3,08 m, lơ lửng 1,7 giây, rơi lại bên mình.
2. Đánh ngang bấm trễ từ vạch cuối sân, cầu cao 1,29 m: đỉnh 4,18 m, bay 1,69 giây.
3. Nút Đập với cầu cao 0,24 m ở vạch cuối sân, bấm đúng nhịp: đỉnh 3,27 m, bay 1,54 giây.

### Bấm lệch nhịp

Bấm đúng nhịp ("Tốt" hoặc "Chuẩn") không mất điểm lần nào ở cả bốn nút (0 trên 286). Bấm trễ thì bỏ nhỏ rúc lưới 11 trên 20 lần; phông 2 trên 15, đánh ngang 2 trên 15, nút Đập 2 trên 12.

### Nhảy đập

- 69 lần chạm cầu bằng nút Đập ở độ cao từ 2,7 m: 68 lần nhảy. Lần còn lại người chơi thử ghi là không nhảy ở 3,17 m; người đứng dưới đất không với tới độ cao đó (tối đa 3,05 m) nên gần như chắc là ghi sót, nhưng **không kiểm lại được.**
- Không lần nào nhảy khi cầu ở 2,0 đến 2,7 m (27 lần), và không nút nào khác làm nhân vật nhảy.
- Cả 68 lần đều trúng: 45 "Tốt", 23 "Chuẩn". Độ cao chạm cầu 2,72 đến 3,34 m.
- Tốc độ cầu rời vợt: nhảy đập "Chuẩn" 54,6 m/s; đứng đập "Chuẩn" 40,2 đến 51,5 m/s.
- Giá phải trả: chân bị giữ 0,18 giây sau mỗi lần. Sau một cú nhảy đập bị trả lại, người chơi thử không kịp quả kế tiếp 16 trên 48 lần; sau một cú đứng đập bị trả lại, 5 trên 16 lần. Tức là không thấy thiệt hơn.
- 20 trên 68 cú ăn điểm ngay; máy mức Vừa trả lại phần lớn.

### Màn hình chọn và hai nhân vật

| Cỡ | Thấy đủ sáu nhân vật | Chọn được | "Vào trận" lúc chơi thử |
|---|---|---|---|
| 1280×720 | có, ba cột | 6 trên 6 | bị mép dưới cắt |
| 390×844, cảm ứng | có, hai cột | 6 trên 6 | bị mép dưới cắt |
| 740×360, cảm ứng | có, ba cột | 6 trên 6 | phải vuốt 437 px |

Không chỗ nào chồng lên nhau hay bị cắt chữ. Út Mai và Chị Sen dễ nhận ra và dễ phân biệt; đối thủ tự động là người còn lại.

### Trận đấu

| Phiên | Cách chơi | Kết quả |
|---|---|---|
| Út Mai, sân trường, Dễ | bàn phím | thắng 11–0 trong 113 giây |
| Chị Sen, nhà thi đấu, Vừa | bàn phím | thắng 11–5 trong 173 giây; loạt đánh trung bình 5,8 lần chạm, dài nhất 20 |
| Chị Sen, nhà thi đấu, Dễ | cảm ứng, cầm dọc | thắng 11–4 |
| Út Mai, sân trường, Vừa | cảm ứng, cầm ngang | 6–7 khi dừng ở phút 2,5; loạt dài nhất 26 |
| Út Mai, nhà thi đấu, Vừa, chỉ nhảy đập | bàn phím | 10–10 khi dừng ở phút 4 |

Điều tốt, theo người chơi thử: mức Vừa cho loạt đánh thật và thắng được; các cú khác nhau rõ; thuận tay và trái tay khớp phía cầu tới ở 356 trên 359 cú; có lao người cứu cầu (54 cú); hai sân đẹp; cảm ứng chạy ở cả hai chiều. Không phiên nào có lỗi trên trang.

## Sửa sau lần chơi thử

| Tìm ra | Sửa | Kiểm lại bằng |
|---|---|---|
| Bỏ nhỏ bấm trễ rúc lưới 11 trên 20 lần | Cú nhẹ lệch nhịp giữ 92 đến 106 % lực thay vì 80 đến 102 %; không cú nào bị nhắm gần lưới hơn 0,3 m | Số đo trên lưới điểm: 46 % không qua lưới còn 9 %; kiểm thử mới |
| Hai cú đánh ngang từ cuối sân vồng 3,3 và 4,2 m | Giới hạn quãng bay tính sau độ lệch của cú đánh, và hạ từ 11 xuống 10,8 m | Kiểm thử mới với 200 cú lệch nhịp |
| "Vào trận" bị mép màn hình cắt | Hàng nút ghim ở cuối màn hình | Ảnh chụp ở ba cỡ: nút nằm trọn trong màn hình lúc vừa mở |

**Ba sửa đổi này chưa được người nào chơi thử lại.**

## Chưa sửa

Xếp theo mức gây khó chịu mà người chơi thử nêu; chi tiết ở `TECHNICAL_NOTES.md`, mục "Giới hạn đã biết ở Đợt 2b".

1. Bỏ nhỏ với cầu thấp đổi kiểu theo chỗ đứng (trong hay ngoài 2,2 m cách lưới) mà màn hình không báo.
2. Cầu thấp phải bấm sớm hơn bản năng: 69 trên 97 cú vung hụt là bấm khi cầu đã dưới 0,8 m.
3. Mức Dễ quá yếu.
4. Hất cầu bay cao và lâu, làm loạt đánh chậm.
5. Nhảy đập bấm sớm nhất luôn chỉ được "Tốt".
6. Vung hụt khi cầu rơi dốc ngay sau lưng (2 lần).
7. Thẻ hướng dẫn trên điện thoại cầm ngang; bảng báo điểm che vạch cuối sân bên kia trên điện thoại cầm dọc.

## Chưa kiểm tra

- Điện thoại thật và máy yếu. Người chơi thử thấy trận đấu chạy chậm lại khi máy quá tải.
- Âm thanh, tạm dừng, phím mũi tên trên màn hình chọn, xoay máy giữa trận, "Đánh lại", "Đổi nhân vật" (các kiểm thử trình duyệt có phủ tạm dừng, phím mũi tên và xoay máy).
- Một trận "Đủ luật" chơi nghiêm túc tới hết.
- Lý Tông Vỹ và Lâm Đan chỉ được dùng trong các phiên lấy mẫu.
- Mức Vừa mới có một trận trọn vẹn chơi nghiêm túc.
