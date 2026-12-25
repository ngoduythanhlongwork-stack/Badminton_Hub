# SÂN NHÀ

Game cầu lông chạy trên trình duyệt, mang không khí sân phong trào Việt Nam. Đây là một gói tách riêng (ADR-024): không đăng nhập, không gọi API, không lưu gì lên máy chủ (D-30).

Trạng thái: **Đợt 1a, bản thô chơi được.** Luật, vật lý cầu, di chuyển, chạm vợt, máy đối thủ, bàn phím và cảm ứng đã chạy. Người và sân còn là hình khối tạm; sân trường, hai nhân vật, chuyển động và âm thanh đầy đủ thuộc Đợt 1b. Thiết kế: `docs/superpowers/specs/2026-12-25-san-nha-game-design.md`.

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

Ảnh chụp các màn để xem bằng mắt: `npx playwright test shots`, kết quả ở `test-results/shots/`.

## Tham số địa chỉ (để kiểm thử và quay hình)

| Tham số | Tác dụng |
|---|---|
| `?auto=1` | Máy chơi cả hai bên |
| `?speed=8` | Thời gian mô phỏng nhanh gấp 8 |
| `?seed=7` | Trận lặp lại y hệt |
| `?debug=1` | Gắn `window.__sanNha` để đọc trạng thái |

Cách điều khiển: xem `controls.md`. Kiến trúc và các quyết định: `TECHNICAL_NOTES.md`. Giấy phép: `licences.txt`.
