# HUYỀN THOẠI SÂN CẦU

Game cầu lông chạy trên trình duyệt, kể chuyện một cậu học trò mê cầu lông: bắt đầu ở sân trường, giỏi dần lên tới khi đánh giải lớn trong nhà thi đấu (hai sân của game). Tên cũ là SÂN NHÀ, đổi ngày 2026-12-28 (D-32). Đây là một gói tách riêng (ADR-024): không đăng nhập, không gọi API, không lưu gì lên máy chủ (D-30). Tên trong mã giữ như cũ: `window.__sanNha`, lớp CSS `sn-` và hai khóa `sannha.*`.

Trạng thái: **Đợt 2 đã đóng (2b, 2026-12-30); Đợt 2c (2026-12-31) sửa sáu chỗ lần chơi thử mù thứ hai chê và quay lại đoạn phim trang chủ, xem "Sau lần chơi thử mù thứ hai" trong `TECHNICAL_NOTES.md`.** Hai sân (sân trường; nhà thi đấu có trọng tài, khán đài gần hai nghìn người và nhạc riêng), sáu nhân vật (Tí Lửa, Anh Hai, Út Mai, Chị Sen, Lý Tông Vỹ, Lâm Đan; hai tên cuối là tên người thật theo quyết định của chủ dự án, chưa xin phép, xem `TECHNICAL_NOTES.md`), đánh đơn với máy ở hai mức, bàn phím và cảm ứng, bốn nút đánh mà nút nào ra đúng loại cú đó, nhân vật tự chọn trái tay, tự nhảy đập và tự lao người cứu cầu, tiếng vợt tổng hợp, khán giả và nhạc nền là bản thu CC0. Chủ dự án đã bỏ khỏi Đợt 2: máy mức Khó, tay cầm, đổi phím, phím H và F3, bảng chọn mức đồ họa (game tự giữ mức đẹp nhất mà máy chạy mượt). Chưa có: lối đánh riêng cho từng nhân vật, đánh đôi, cú đặc biệt, phát lại, bình luận. Kết quả kiểm tra: `QA_REPORT.md`, `PERFORMANCE_REPORT.md`. Thiết kế: `docs/superpowers/specs/2026-12-25-san-nha-game-design.md`.

Trong ứng dụng web, game được phục vụ ở `/huyen-thoai-san-cau` (địa chỉ cũ `/san-nha` chuyển hướng về đây; xem `src/web/README.md`).

## Chạy

Cần Node 22.

```bash
npm ci
npm run dev        # mở địa chỉ Vite in ra, thường là http://localhost:5173
```

Bản dựng:

```bash
npm run build      # ra thư mục dist/
npm run preview    # phục vụ dist/ ở http://localhost:4173
```

`dist/index.html` dùng ES module nên **không mở trực tiếp bằng `file://` được**; phải có máy chủ tĩnh (`npm run preview` là đủ). Mọi đường dẫn trong bản dựng là tương đối, nên đặt `dist/` dưới thư mục con nào cũng chạy.

Muốn thử trên điện thoại cùng mạng Wi-Fi: `npm run dev -- --host`, rồi mở địa chỉ "Network" mà Vite in ra.

## Kiểm tra

```bash
npm run lint
npm run typecheck
npm run test       # mô phỏng, luật, máy, nhập liệu, luồng màn hình
npm run e2e        # trình duyệt thật: khung máy tính và khung điện thoại
```

`npm run e2e` cần Chromium của Playwright: `npx playwright install --only-shell chromium`.

Ba lượt chạy để xem và đo, không tính đạt hay trượt, chỉ chạy khi gọi đúng tên:

| Lệnh | Cho ra |
|---|---|
| `npx playwright test shots --workers=1` | Ảnh các màn hình, ở `test-results/shots/` |
| `npx playwright test closeups` | Ảnh cận cảnh hai nhân vật ở từng thời điểm của cú đánh, ở `test-results/closeups/` |
| `npx playwright test perf --workers=1` | Thời gian mỗi khung hình trên card đồ họa của máy đang chạy, in ra màn hình |
| `npx playwright test record` | Quay lại đoạn phim 16 giây (sân trường rồi nhà thi đấu) và ảnh bìa cho trang chủ, ghi vào `src/web/public/media/`. Cần Microsoft Edge trên máy (để mã hóa MP4) |

Các kiểm tra trình duyệt vẽ bằng phần mềm (không cần card đồ họa), nên chậm hơn máy thật nhiều lần; vì thế chỉ chạy hai trình duyệt cùng lúc.

## Tham số địa chỉ (để kiểm thử và quay hình)

| Tham số | Tác dụng |
|---|---|
| `?auto=1` | Máy chơi cả hai bên |
| `?speed=8` | Thời gian mô phỏng nhanh gấp 8 |
| `?seed=7` | Trận lặp lại y hệt |
| `?debug=1` | Gắn `window.__sanNha` để đọc trạng thái |
| `?hold=1` | Đồng hồ đứng yên, chờ `__sanNha.advance(giây)`: để chụp đúng một thời điểm |

Cách điều khiển: xem `controls.md`. Kiến trúc và các quyết định: `TECHNICAL_NOTES.md`. Giấy phép: `licences.txt`.
