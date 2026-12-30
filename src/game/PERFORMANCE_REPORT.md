# HUYỀN THOẠI SÂN CẦU: báo cáo hiệu năng, Đợt 2b

Đo ngày 2026-12-30, sau khi thêm hai nhân vật, cú nhảy đập và luật "nút nào ra cú đó". Bản so sánh là `main` (4c69fe8; phần game giống hệt c634273, nơi nhánh này tách ra).

## Kết luận

- **Độ mượt bằng bản trước.** Ở 60 Hz, 99 % khung hình vẫn là 16,8 ms ở cả hai sân, trên màn hình máy tính lẫn khung điện thoại. Chi phí mỗi khung của bản mới và của `main`, đo xen kẽ trên cùng máy, chênh nhau ít hơn độ dao động giữa hai lượt đo của cùng một bản.
- **Hai nhân vật nữ** thêm khoảng 6.200 tam giác và 5 lệnh vẽ khi có mặt trên sân (váy, tóc, mi); chi phí thêm không quá 0,2 ms mỗi khung, nằm trong độ dao động của phép đo.
- **Phần tính đường bay lúc vợt chạm cầu nhẹ hơn bản trước** ở các cú bỏ nhỏ và giao ngắn (còn khoảng một nửa), bằng ở phông và hất cầu, và nặng hơn chút ít ở cú đánh ngang (0,9 ms so với 0,4 đến 1 ms). Khung hình có cú chạm cầu chỉ đắt hơn khung thường chừng 1 ms, ở cả hai bản.
- **Đồ họa giữ một mức duy nhất, không có bảng tùy chỉnh** (chủ dự án quyết định 2026-12-30): bóng đổ, quầng sáng, chỉnh tông màu đều bật, tỉ lệ điểm ảnh tối đa 2. Máy nào không kham nổi thì game tự bỏ dần (xem cuối báo cáo). Trên máy đo, bộ tự hạ đó không phải can thiệp lần nào.
- **Chưa đo trên điện thoại thật nào**, và chưa đo ở màn hình 120 Hz. Mọi con số dưới đây là của một máy tính.

## Máy và cách đo

Card tích hợp **Intel UHD Graphics 770**, Chromium của Playwright không cửa sổ, ANGLE trên Direct3D 11. Trận hai máy tự đánh, hạt giống 5. Hai khung: 1920×1080 tỉ lệ điểm ảnh 1 và 390×844 tỉ lệ điểm ảnh 2.

Ba phép đo, vì chúng trả lời ba câu hỏi khác nhau:

1. **Có rớt khung hình không:** game chạy theo nhịp màn hình 60 Hz, ghi khoảng cách giữa các khung (`npx playwright test perf --workers=1`, 30 giây mỗi lượt).
2. **Mỗi khung tốn bao nhiêu:** không bị màn hình chặn; mỗi khung chạy một bước 1/60 giây rồi đọc lại một điểm ảnh để buộc card vẽ xong. 1.800 khung mỗi lượt, hai lượt, bản `main` và bản mới xen kẽ nhau trong cùng một trình duyệt.
3. **Khung chậm rơi vào lúc nào:** như phép 2, kèm ghi lại việc gì xảy ra ở từng khung (chạm cầu loại gì, hết điểm, đang nhảy).

## 1. Ở 60 Hz

Bản mới, 30 giây mỗi dòng:

| Khung | Sân | Trung bình | 1 % khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|---|
| 1920×1080, tỉ lệ 1 | sân trường | 17,0 ms | 16,8 ms | 228 | 129 nghìn |
| 1920×1080, tỉ lệ 1 | nhà thi đấu | 17,0 ms | 16,8 ms | 274 | 185 nghìn |
| 390×844, tỉ lệ 2 | sân trường | 17,0 ms | 16,8 ms | 188 | 103 nghìn |
| 390×844, tỉ lệ 2 | nhà thi đấu | 16,7 ms | 16,8 ms | 262 | 121 nghìn |

Ở cả bốn dòng bóng đổ và quầng sáng còn bật, tỉ lệ điểm ảnh giữ nguyên: bộ tự hạ chất lượng không can thiệp.

**Khung khựng trong trình duyệt không cửa sổ.** Mỗi lượt có vài khung dài 67 đến 200 ms. Đây là hiện tượng đã ghi trong `TECHNICAL_NOTES.md` từ đợt 2026-12-28 (card đứng lại vài khung sau mỗi lần đẩy ảnh bảng điểm lên), không phải của đợt này. Đếm số khung dài hơn 25 ms trong 20 giây, hai lượt, hai bản xen kẽ:

| Khung | Sân | `main` | Bản mới |
|---|---|---|---|
| 1920×1080 | sân trường | 8 và 9 | 9 và 9 |
| 1920×1080 | nhà thi đấu | 5 và 6 | 6 và 6 |
| 390×844 | sân trường | 6 và 6 | 8 và 6 |
| 390×844 | nhà thi đấu | 4 và 4 | 4 và 4 |

Hai bản như nhau. Lần đo trong Edge thật ở đợt trước cho 0 đến 1 khung chậm mỗi 30 giây; **đợt này không đo lại trong Edge thật.**

## 2. Chi phí mỗi khung, `main` so với bản mới

Trung bình của 1.800 khung, hai lượt (lượt 1 / lượt 2). Trong ngoặc là mốc 99 %.

| Khung | Sân | `main`, Tí Lửa | Bản mới, Tí Lửa | Bản mới, Út Mai |
|---|---|---|---|---|
| 1920×1080 | sân trường | 7,8 / 7,3 ms (12,7 / 10,6) | 8,4 / 7,2 ms (12,9 / 10,5) | 8,3 / 7,6 ms (13,6 / 10,6) |
| 1920×1080 | nhà thi đấu | 10,8 / 10,8 ms (15,5 / 15,5) | 10,7 / 10,5 ms (15,4 / 15,8) | 10,9 / 10,9 ms (16,1 / 17,2) |
| 390×844 | sân trường | 5,4 / 5,3 ms (9,1 / 7,5) | 5,6 / 5,4 ms (8,3 / 7,6) | 5,4 / 5,5 ms (8,0 / 8,0) |
| 390×844 | nhà thi đấu | 6,4 / 6,4 ms (9,7 / 9,5) | 6,4 / 6,5 ms (9,6 / 9,6) | 6,6 / 6,4 ms (10,3 / 9,5) |

Số khung tốn hơn 16,7 ms trong 1.800 khung: sân trường 1920×1080 `main` 4 và 0, bản mới 3 và 1; nhà thi đấu 1920×1080 `main` 8 và 8, bản mới 4 và 5, với Út Mai 7 và 27 (lượt 27 khung là một lượt nhiễu: trung bình của nó vẫn là 10,9 ms); khung điện thoại 0 đến 1 ở mọi dòng.

Nhà thi đấu ở 1920×1080 vẫn là chỗ đắt nhất, như đợt trước: còn dư chừng 35 % thời gian của một khung 60 Hz trên card tích hợp này.

## 3. Khung chậm rơi vào lúc nào

Khung điện thoại, 1.800 khung mỗi sân mỗi bản:

- **Khung có cú chạm cầu** tốn hơn khung thường khoảng 0,5 đến 1,5 ms ở cả hai bản (nhà thi đấu, bản mới: thường 6,2 ms, khung chạm cầu 6,7 đến 7,8 ms, cao nhất 9,7 ms). Không khung chạm cầu nào của bản mới nằm trong tám khung chậm nhất.
- Tám khung chậm nhất của mỗi lượt là khung **không có việc gì của mô phỏng** (dao động của card), khung **hết điểm** (đẩy ảnh bảng điểm), và ở bản mới hai khung lúc **đang nhảy đập** (13 và 15 ms ở nhà thi đấu, 10 ms ở sân trường). Cú đập nào cũng kéo theo hiệu ứng vệt và chớp; bản mới có nhiều cú đập hơn vì máy đập nhiều hơn.

## Phần tính đường bay

Mỗi lần vợt chạm cầu, `solveLaunch` bay thử nhiều đường trong đúng bước mô phỏng đó. Đo trong Node, trung bình trên lưới điểm chạm và điểm rơi khắp sân:

| Cú | `main` | Bản mới | Kết quả |
|---|---|---|---|
| Bỏ nhỏ, bỏ nhỏ sát lưới, giao ngắn | khoảng 2,0 ms | khoảng 1,0 ms | giống hệt ở 10.935 trường hợp |
| Phông, hất cầu, giao cao | 0,40 đến 0,45 ms | 0,31 đến 0,35 ms | giống hệt |
| Đập | 0,17 ms | 0,16 ms | 25 trong 972 trường hợp lệch 1 đến 2 m/s, đều qua lưới |
| Đánh ngang | 0,4 đến 1 ms | khoảng 0,9 ms | đổi có chủ đích (xem `TECHNICAL_NOTES.md`) |

Bản nháp đầu của đợt này để cú đánh ngang tốn hơn 4 ms; người soát mã đo ra và nó được viết lại trước khi đo các bảng trên.

## Mức đồ họa

Một mức, không có bảng chọn. Bật: bóng mặt trời mềm, quầng sáng (bỏ qua khi không có gì sáng trong khung), chỉnh tông màu, sương, tỉ lệ điểm ảnh bằng của màn hình nhưng không quá 2. Khi khung hình chậm kéo dài một giây rưỡi (dưới khoảng 42 khung mỗi giây), `render/quality.ts` bỏ lần lượt: quầng sáng, rồi một phần tư số điểm ảnh mỗi lần, rồi bóng đổ. Bước nào không làm khung hình nhanh lên ít nhất 10 % thì được trả lại, vì khi đó chậm là do màn hình (điện thoại bật tiết kiệm pin) chứ không phải do game.

## Chưa đo

- Điện thoại thật, bất kỳ máy nào. Chủ dự án đã chơi trên một điện thoại ở các đợt trước và nói ổn; không có số đo.
- Màn hình 120 Hz và 144 Hz. Như đợt trước: nhà thi đấu 1920×1080 trên card này (10,8 ms mỗi khung) không kịp 120 khung hình mỗi giây.
- Edge hoặc Chrome thật (có cửa sổ) ở đợt này.
- Card rời, và máy yếu hơn máy đo.
