# Thiết kế: game SÂN NHÀ và mục giới thiệu trên trang chủ

Trạng thái: **có hiệu lực từ 2026-12-25.** Người dùng không duyệt từng mục; người dùng giao quyền tự quyết ("có thể bỏ qua những câu hỏi đến tôi, tôi cho bạn tự quyết định"). Chỗ nào ghi **(tự quyết)** là lựa chọn của người viết thiết kế, không phải điều người dùng đã nói, và người dùng có thể đổi bất cứ lúc nào.

Nguồn: bản mô tả "SÂN NHÀ – Vietnamese Badminton 3D Game" người dùng gửi ngày 2026-12-25 (20 mục), cộng ba điều người dùng nói thêm trong buổi trao đổi. Bản mô tả gốc không nằm trong repo. **Với Đợt 1–3, tài liệu này là nguồn yêu cầu duy nhất**; bản gốc chỉ là bối cảnh, và chỗ nào hai bên khác nhau thì tài liệu này thắng. Các đợt sau cần bản gốc: người dùng nên lưu nó vào `docs/superpowers/specs/2026-12-25-san-nha-brief.md`.

## 1. Vì sao làm

Trang chủ (`src/web/app/(marketing)/page.tsx`) đang thấy trống. Người dùng muốn có một game cầu lông mang không khí sân phong trào Việt Nam để người ghé trang có thứ để xem và chơi.

Người dùng đã nói rõ:

- Trang chủ **không** chứa game. Trang chủ có một **video ngắn giới thiệu game** và bên dưới là nút **"Chơi nhanh"** dẫn sang game.
- Game phải chơi được bằng **cảm ứng** và phải **đáp ứng đầy đủ cho người dùng máy tính** (bàn phím).
- Thứ tự ưu tiên trong bản mô tả gốc (mục 20) giữ nguyên: chơi được thật, cảm giác điều khiển, vật lý cầu, chuyển động nhân vật, hình ảnh, bản sắc Việt, nội dung, hiệu năng.

## 2. Hai phần việc và thứ tự

Đây là hai phần việc tách rời, làm lần lượt:

| Đợt | Việc | Kết quả |
|---|---|---|
| 1a | Game, bản thô | Trận đánh đơn với máy chơi trọn từ đầu tới cuối bằng bàn phím và cảm ứng, hình khối đơn giản: vật lý cầu, di chuyển, chạm vợt, luật, máy, giao diện tối thiểu |
| 1b | Game, lên hình | Sân trường, hai nhân vật, chuyển động, âm thanh, các màn hình hoàn chỉnh trên nền bản thô |
| 2 | Game, hoàn thiện | Thể lực, nhảy đập, tay cầm, đổi phím, máy mức Khó, mức đồ họa, nhạc, báo cáo kiểm thử và hiệu năng |
| 3 | Mục giới thiệu trên trang chủ | Video quay từ game thật + nút "Chơi nhanh" |
| Sau | Mở rộng nội dung | Ba sân còn lại, ngày/đêm, 10 nhân vật, Nhịp Điệu, replay, bình luận, giải đấu, tập luyện, hai người chơi, xem máy đấu, photo mode |

Tài liệu này mô tả chi tiết Đợt 1 và Đợt 3, nêu phạm vi Đợt 2. Các đợt "Sau" cần thiết kế riêng khi tới lượt.

**(tự quyết)** Đợt 1 tách làm hai để cảm giác điều khiển được thử trước khi tốn công cho phần hình: bản thô 1a là lúc rẻ nhất để sửa vật lý và nhịp đánh. Người dùng chơi thử được từ 1a trở đi; việc xây không dừng lại chờ, nhận xét tới lúc nào thì đưa vào lúc đó.

**(tự quyết)** Đợt 3 làm sau Đợt 2, để người ghé trang không bị dẫn tới một bản chưa mài giũa. Người dùng có thể kéo Đợt 3 lên ngay sau Đợt 1 nếu thấy bản đó đủ tốt khi chơi thử.

Chưa có hệ thống triển khai nào trong repo (CI chỉ kiểm tra; nơi chạy chính thức còn là quyết định mở trong `ARCHITECTURE_DECISIONS.md`). Vì vậy game được gộp vào `main` qua PR như mọi phần khác; trước Đợt 3 không trang nào dẫn tới nó.

## 3. Mục tiêu, ngoài phạm vi, điều phải tránh

**Mục tiêu Đợt 1**

- Mở game, vào trận trong tối đa hai lần bấm, đánh hết một trận, thấy kết quả, đánh lại.
- Cùng một bản chạy tốt bằng bàn phím trên máy tính và bằng cảm ứng trên điện thoại (dọc và ngang).
- Quả cầu bay như cầu lông: rời vợt rất nhanh, chậm lại rõ, rơi gần như thẳng đứng ở cuối đường bay.
- Vợt phải chạm cầu thì cầu mới đi. Đánh hụt là có thật.
- Nhìn vào nhận ra sân trường Việt Nam.

**Ngoài phạm vi Đợt 1**: đánh đôi, thể lực, chỉ số nhân vật, Nhịp Điệu, replay, bình luận, giải đấu, tập luyện, hai người chơi, xem máy đấu, photo mode, tay cầm, đổi phím, gió, ngày/đêm, ba sân còn lại, 10 nhân vật còn lại.

**Điều phải tránh**

- Một bản trình diễn 3D đẹp mà không chơi được, hoặc có đủ nút mà không có trận đấu thật.
- Chuyển động giả che lỗi vật lý: cầu bay theo đường vẽ sẵn, nhân vật trượt trên sân, máy dịch chuyển tức thời hay biết trước phím người chơi.
- Trang chủ nặng lên, hoặc nút "Chơi nhanh" tranh chỗ với nút "Tìm kèo".
- Game dính vào tài khoản: không điểm, không bảng xếp hạng, không lưu gì lên máy chủ.
- Báo cáo đạt mức nào đó khi chưa đo hoặc chưa thử.

## 4. Giới hạn cần biết trước

- **Không có họa sĩ dựng hình.** Nhân vật, sân, vật dụng, chuyển động và âm thanh đều tạo bằng mã. Mục tiêu là một phong cách nhất quán, có cá tính (mảng màu phẳng, viền nét kiểu truyện tranh). Nó sẽ không ngang nhân vật dựng tay của game thương mại, và tiêu chí "ảnh chụp nào cũng như game thương mại" trong bản gốc không được cam kết.
- **Cảm giác điều khiển chỉ người chơi thật đánh giá được.** Tác tử tự động kiểm tra được màn hình, lỗi, luật và việc trận đấu kết thúc đúng; nó không phản xạ theo thời gian thực như người. Mỗi đợt game kết thúc bằng việc người dùng tự chơi thử.
- **Hiệu năng** chỉ được đo trên máy phát triển (Windows) và trên khung hình điện thoại giả lập. Mục tiêu MacBook Air M3 trong bản gốc và điện thoại thật chưa đo được nếu người dùng không thử giúp.
- **Mức thiết bị (tự quyết)**: nhắm 60 khung hình/giây trên máy tính và điện thoại đời mới; sàn 30 khung hình/giây trên điện thoại Android tầm trung khoảng năm 2021. Trình duyệt: bản hiện hành của Chrome, Edge, Firefox, Safari. Trình duyệt nhúng trong ứng dụng (Zalo, Facebook) phải mở và chơi được nhưng không được kiểm thử riêng. Game không dựa vào toàn màn hình hay khóa hướng xoay.

## 5. Game, Đợt 1

### 5.1 Người chơi đi qua những gì

1. **Màn mở đầu**: sân trường, máy quay lượn chậm, một nhân vật khởi động vợt, tên SÂN NHÀ và câu "Một cây vợt, một khoảng sân, một trận không nhường." Nút chính: **Đánh nhanh**.
2. **Chọn nhanh**: một trong hai nhân vật, độ khó (Dễ, Vừa), độ dài trận. Mặc định có sẵn, bấm một lần là vào trận. Hai nhân vật khác nhau về hình dáng và trang phục, Đợt 1 chưa khác chỉ số **(tự quyết phần ngoại hình)**:
   - **Tí Lửa**: trẻ, nhỏ con, gầy, tóc dựng; áo thun đỏ cam, quần đùi đen, giày trắng, vợt cam. Dáng đứng nhấp nhổm, mừng điểm ồn ào.
   - **Anh Hai**: khoảng bốn mươi, vai rộng, hơi đậm người, tóc húi cua; áo polo xanh chàm, quần đùi xám, băng mồ hôi cổ tay, vợt xanh. Dáng đứng điềm tĩnh, mừng điểm bằng một cái gật.
3. **Hướng dẫn lần đầu**: một lớp phủ ngắn chỉ đúng cách điều khiển của thiết bị đang dùng (phím hoặc nút cảm ứng). Lần sau không hiện lại, mở lại được từ màn tạm dừng.
4. **Trận đấu**: bảng điểm, tên hai bên, dấu người giao cầu, số game, chữ báo nhịp đánh (Chuẩn / Tốt / Trễ / Hụt). Bảng điểm không che sân và đường cầu.
5. **Tạm dừng**: tiếp tục, xem điều khiển, bật/tắt tiếng, thoát.
6. **Kết quả**: tỉ số, đánh lại, đổi nhân vật, và một dòng dẫn về sản phẩm: "Muốn đánh thật? Tìm kèo trên Badminton Hub" → `/matches` **(tự quyết)**.

Toàn bộ chữ là tiếng Việt, phông chữ đủ dấu, đóng gói kèm game.

**Giao diện của game là một thế giới riêng (tự quyết).** Nó không dùng bảng màu và thành phần của `DESIGN.md` (vốn viết cho ứng dụng tìm kèo): game lấy cảm hứng từ bảng điểm lật tay và biển hiệu sân phong trào. Nó dùng chung hai phông chữ của sản phẩm (Barlow Condensed cho tiêu đề và số, Be Vietnam Pro cho chữ thường; cả hai đủ dấu tiếng Việt, giấy phép OFL) để game và trang chủ vẫn là họ hàng. Các màn hình của game vẫn qua cổng chất lượng impeccable (`critique`, `audit`) với hướng thiết kế riêng ghi trong `src/game/TECHNICAL_NOTES.md`.

### 5.2 Luật

- Đánh đơn, tính điểm theo từng pha cầu: bên thắng pha cầu được điểm và giao pha sau **(tự quyết: theo luật BWF hiện hành; câu "phân biệt lượt giao cầu và quyền ghi điểm" trong bản gốc được hiểu là theo dõi đúng ai giao và giao từ ô nào)**.
- Ô giao cầu theo điểm chẵn/lẻ của người giao; cầu giao phải rơi vào ô chéo, sân đơn (biên dọc trong, biên cuối ngoài).
- Hai độ dài trận: **Đánh nhanh** một game 11 điểm, cách 2, tối đa 15 (mặc định) **(tự quyết)**; **Đủ luật** ba game 21 điểm, cách 2, tối đa 30, đổi sân sau mỗi game.
- Lỗi: cầu rơi ngoài sân, mắc lưới, không qua lưới, giao sai ô.

### 5.3 Điều khiển

Một lớp "hành động" chung; bàn phím và cảm ứng cùng gửi về lớp này, để tay cầm và việc đổi phím ở Đợt 2 chỉ là thêm nguồn.

| Hành động | Bàn phím | Cảm ứng |
|---|---|---|
| Di chuyển | W A S D hoặc phím mũi tên | Cần ảo bên trái |
| Phông cầu (cao, sâu) | I | Nút Phông |
| Bỏ nhỏ | U | Nút Bỏ nhỏ |
| Đập cầu | L | Nút Đập |
| Đánh ngang (drive) | J | Nút Ngang |
| Tạm dừng | Esc | Nút tạm dừng |

- Hướng đang giữ lúc vợt chạm cầu quyết định điểm rơi (trái/phải, sâu/ngắn).
- Thuận tay hay trái tay do vị trí cầu so với người quyết định **(tự quyết: lệch bản gốc, nơi J và K là hai phím riêng; K để dành cho Đợt 2)**.
- Hai cú đánh theo hoàn cảnh: bấm Bỏ nhỏ khi đứng sát lưới thành **bỏ nhỏ sát lưới**; bấm Phông khi cầu thấp hơn mép lưới thành **hất cầu**. Giao cầu: Phông là giao cao, Bỏ nhỏ là giao ngắn.
- Điện thoại: chơi được cả dọc và ngang, dọc là chính vì người từ trang chủ đang cầm dọc **(tự quyết)**. Nút đủ lớn cho ngón cái, không che vùng cầu rơi phía người chơi.
- Máy tính: không cần chuột trong trận.

Đợt 1 có sáu cú đánh và hai kiểu giao: phông, bỏ nhỏ, đập, đánh ngang, bỏ nhỏ sát lưới, hất cầu. Mỗi cú có quỹ đạo, tốc độ và động tác riêng.

### 5.4 Quả cầu

- Mô phỏng chạy ở bước thời gian cố định, tách khỏi tốc độ khung hình, theo đơn vị mét và giây, sân đúng kích thước BWF (13,4 × 6,1 m, sân đơn rộng 5,18 m, lưới 1,55 m ở cột).
- Lực cản tỉ lệ với bình phương vận tốc, với vận tốc rơi tới hạn cỡ 6,8 m/s như cầu thật. Chính điều này tạo ra đường bay đặc trưng; không dùng đường cong vẽ sẵn.
- Sau khi rời vợt, chỉ vật lý quyết định đường bay. Bộ giải chọn vận tốc và góc ban đầu để cú đánh rơi gần điểm ngắm và qua lưới với khoảng hở đúng kiểu cú đánh; sai số thêm vào theo nhịp đánh.
- Đầu cầu luôn hướng về phía trước, có một nhịp lật ngắn ngay sau khi chạm vợt.
- Chạm sân: dừng gần như tại chỗ, lăn nghiêng một chút. Chạm lưới: mất tốc độ và rơi.
- Gió và cầu cắt để dành cho sau.

### 5.5 Vợt chạm cầu

- Mỗi cú vung có ba pha: lấy đà, vùng chạm, thu vợt. Trong vùng chạm, đầu vợt là một khối cầu quét theo cung vung; có giao với đường đi của quả cầu thì mới tính là chạm.
- Cung vung nằm trong phần mô phỏng. Hình vẽ cánh tay và vợt bám theo đúng cung đó, nên thứ người chơi thấy là thứ đã chạm.
- Game tự chọn cung vung đi qua điểm cầu sẽ tới nếu người chơi đứng trong tầm với. Người chơi phải lo **đứng đúng chỗ** và **bấm đúng lúc**, không phải ngắm từng điểm ảnh.
- Nhịp đánh theo độ lệch thời gian so với điểm chạm đẹp nhất: **Chuẩn** (cầu đi đúng ý, mạnh), **Tốt** (ổn), **Trễ** (yếu hoặc lệch hướng), **Hụt** (không chạm). Ngưỡng cụ thể do người xây chỉnh khi chơi thử.
- Phản hồi: chữ báo nhịp, tiếng chạm khác nhau theo lực và kiểu cú đánh, một nhịp khựng hình rất ngắn ở cú đập Chuẩn.

### 5.6 Di chuyển

- Vận tốc có gia tốc và giảm tốc; đổi hướng tốn thời gian. Không dừng và quay đầu tức thì.
- Nhún chân chờ (split step) khi đối thủ sắp chạm cầu; bước dài (lunge) khi với cầu ở rìa tầm; sau cú vung có một khoảng hồi mới chạy lại được.
- Bàn chân bám sân trong lúc trụ: nhịp bước theo quãng đường đi được, chân đặt bằng giải ngược khớp. Nhân vật không được trượt.
- Chạy nhanh (Shift) và nhảy đập (Space) để dành Đợt 2, cùng với thể lực.

### 5.7 Máy

- Máy điều khiển nhân vật qua đúng lớp hành động của người chơi và chịu đúng luật di chuyển, tầm với, thời gian vung. Không có đường tắt.
- Máy chỉ "thấy" cú đánh của người chơi sau một độ trễ phản xạ, đoán điểm rơi có sai số, rồi mới di chuyển.
- Chọn cú đánh theo luật đơn giản: cầu cao và mình đứng vững thì đập, đối thủ lùi sâu thì bỏ nhỏ, đối thủ lệch một bên thì đánh sang bên kia, bị ép thì hất cầu.
- Dễ và Vừa khác nhau ở độ trễ phản xạ, sai số đoán điểm rơi, tỉ lệ chọn cú đánh dở và sai số nhịp đánh. Mức Khó để Đợt 2.

### 5.8 Hình ảnh và âm thanh

- **Sân trường**: tường vàng, cửa sổ chớp xanh, cây phượng, cột cờ, ghế đá, bình nước, cặp sách, xe đạp, vài học sinh đứng xem có cử động và phản ứng khi có điểm. Nắng xiên, bóng đổ từ một nguồn sáng chính, lá cây lay.
- Vật thể có hình dáng thật (bo cạnh, tiện tròn, đùn khối), chất liệu vẽ bằng mã (vệt ố trên tường, sơn sân mòn). Không dựng cảnh bằng các khối hộp trơn.
- **Nhân vật**: bộ xương dựng bằng mã, thân hình và trang phục khác nhau cho Tí Lửa và Anh Hai, khuôn mặt nét truyện tranh. Động tác: đứng chờ, chạy, sáu cú đánh, giao cầu, mừng, thất vọng.
- **Máy quay**: sau lưng và trên cao phía người chơi, nhích nhẹ theo cầu. Sau khi đổi sân, máy quay sang theo để người chơi luôn ở gần màn hình **(tự quyết)**.
- **Âm thanh** tổng hợp bằng Web Audio, không dùng tệp ghi sẵn: vợt chạm cầu, cầu chạm sân, giày rít, bước chân, lưới rung, còi, tiếng xem và vỗ tay, tiếng nền sân trường. Chỉ phát sau lần chạm hoặc bấm đầu tiên. Nhạc nền để Đợt 2.

### 5.9 Kỹ thuật

- Thư mục riêng `src/game/`: TypeScript chặt, Vite, Three.js với `WebGLRenderer` **(tự quyết: tài liệu Three.js vẫn khuyên dùng nó cho ứng dụng thuần WebGL 2, và độ phủ thiết bị quan trọng hơn tính năng WebGPU)**. Không dùng chung mã với `src/web`, không gọi API, không đăng nhập.
- Phần mô phỏng (cầu, di chuyển, chạm vợt, luật, máy) là mã thuần không phụ thuộc Three.js, để chạy được trong kiểm thử không cần trình duyệt.
- Khi chạy, game không tải gì từ bên ngoài. Phông chữ và thư viện đóng gói kèm; chỉ dùng thứ có giấy phép tự do, ghi trong `src/game/licences.txt`.
- Địa chỉ: cùng tên miền với web, dưới `/san-nha/`. Bản dựng của game được chép vào `src/web/public/san-nha/` lúc dựng web (không đưa vào git). Lưu ý cho người xây: Next không tự trả `index.html` cho đường dẫn thư mục, và `src/web/proxy.ts` chặn đường dẫn chưa nằm trong `PUBLIC_PATHS`; cách xử lý do người xây chọn. Ràng buộc cho việc triển khai sau này: bản dựng web phải thấy được `src/game`, tức là dựng từ gốc repo.
- Game cũng tự chạy được một mình (`npm run dev`, `npm run preview` trong `src/game`), không cần web hay API.
- Ngân sách tải lần đầu của game: khoảng 1,5 MB sau nén **(tự quyết)**.
- Tự hạ độ phân giải dựng hình khi khung hình chậm. Ba mức đồ họa chọn tay để Đợt 2.
- CI thêm một bước cho game: lint, kiểm kiểu, kiểm thử, dựng.

### 5.10 Kiểm thử và điều kiện xong Đợt 1

Tự động:

- Mỗi cú đánh cho quỹ đạo đúng kiểu: phông cao và rơi sâu, bỏ nhỏ rơi ngắn sau lưới, đập đi xuống với tốc độ cao, đánh ngang thấp và nhanh.
- Vung khi cầu ngoài tầm với là hụt; vung đúng lúc là chạm.
- Luật: điểm, người giao, ô giao, cách 2, điểm tối đa, đổi sân, kết thúc trận.
- Hai máy tự đấu hết một trận trong kiểm thử không cần trình duyệt: trận phải kết thúc, không ai vượt giới hạn tốc độ hay tầm với.
- Trong trình duyệt (Playwright), khung máy tính và khung điện thoại có cảm ứng: game mở được, vào trận được, có hình, không có lỗi trong console.

Bằng mắt: chụp các màn (mở đầu, chọn nhanh, giao cầu, đập, cứu cầu, sát lưới, ghi điểm, kết quả) ở cả hai khung, xem từng ảnh, sửa chỗ xấu nhất rồi chụp lại.

Con người: người dùng chơi trọn một trận trên máy tính và một trận trên điện thoại, rồi nhận xét cảm giác điều khiển. Chừng nào chưa có bước này, Đợt 1 được báo là "đã xây và đã kiểm tự động, cảm giác điều khiển chưa có người thử", không phải "xong".

Tài liệu kèm game ở Đợt 1: `README.md`, `controls.md`, `licences.txt`, `TECHNICAL_NOTES.md` trong `src/game/`.

## 6. Game, Đợt 2 (phạm vi)

Thể lực và chạy nhanh; nhảy đập; phím K trái tay; tay cầm; đổi phím; máy mức Khó; ba mức đồ họa và các tùy chỉnh bóng đổ, khử răng cưa, mật độ người xem; nhạc nền; phím H ẩn giao diện; phím F3 bảng gỡ lỗi; mài giũa chuyển động, ánh sáng, máy quay theo nhận xét của người dùng sau Đợt 1. Hai vòng chơi thử mù bằng tác tử mới (đánh giá màn hình, độ dễ hiểu, lỗi), `QA_REPORT.md` và `PERFORMANCE_REPORT.md` với số đo thật.

### 6.1 Đợt 2 như đã làm và đã cắt (2026-12-30)

Chủ dự án xem lại phạm vi trên ngày 2026-12-30 và quyết định như sau. Lý do chung, theo lời chủ dự án: game cần đơn giản, dễ chơi, không thêm nút làm rối người chơi.

| Hạng mục | Kết quả | Ai quyết |
|---|---|---|
| Nhạc nền | Đã làm (Đợt 1b, 2a) | |
| Mài giũa chuyển động, ánh sáng, máy quay | Đã làm (đợt nâng hình ảnh 2026-12-28) | |
| Nhảy đập | Đã làm, **không có nút riêng**: nhân vật tự nhảy khi bấm Đập lúc cầu còn cao | Chủ dự án |
| Phím K trái tay | **Bỏ.** Nhân vật tự chọn trái tay theo phía cầu tới, như từ Đợt 1 | Chủ dự án |
| Nút nào ra đúng cú đó | **Thêm vào Đợt 2**: bấm Ngang là đánh ngang, Đập là đập, Bỏ nhỏ là bỏ nhỏ; chỉ nút Phông mới đưa cầu lên cao. Mục 5.3 không nói gì về việc này; mã Đợt 1 cho nút Đập và nút Ngang gặp cầu thấp thành hất cầu, nay bỏ | Chủ dự án |
| Máy mức Khó | **Bỏ khỏi đợt này** | Chủ dự án |
| Tay cầm, đổi phím | **Bỏ** | Chủ dự án |
| Phím H ẩn giao diện, phím F3 bảng gỡ lỗi | **Bỏ** | Chủ dự án |
| Ba mức đồ họa và các tùy chỉnh | **Bỏ bảng chọn.** Một mức duy nhất, đẹp nhất mà không làm giảm độ mượt; game tự hạ khi máy chậm (`render/quality.ts`) | Chủ dự án |
| Hai nhân vật nữ | **Thêm vào Đợt 2**: Út Mai và Chị Sen, tên và hình tự đặt | Chủ dự án yêu cầu; tên và hình là của người xây |
| Thể lực và chạy nhanh | **Không làm.** Chạy nhanh cần thêm một nút; thể lực mà không có chạy nhanh chỉ làm người chơi chậm đi ở loạt đánh dài, trái với "đơn giản, dễ chơi" | **Người xây tự quyết**, chủ dự án chưa nói rõ về mục này |
| Hai vòng chơi thử mù, `QA_REPORT.md`, `PERFORMANCE_REPORT.md` | Đã làm; hai báo cáo nằm trong `src/game/` | |

Kế hoạch thực hiện: `docs/superpowers/plans/2026-12-30-huyen-thoai-san-cau-2b-strokes.md`.

## 7. Mục giới thiệu trên trang chủ, Đợt 3

- Một mục mới trên trang chủ: tên game, một câu giới thiệu, **video ngắn**, nút **"Chơi nhanh"** dẫn tới game.
- **Video** quay từ game thật bằng kịch bản tự động (không dựng cảnh giả), dài 8–12 giây, lặp, không tiếng, có ảnh chờ. Chỉ tải khi người xem cuộn tới gần. Dung lượng tối đa khoảng 1,5 MB **(tự quyết)**. Khi người xem bật "giảm chuyển động": chỉ hiện ảnh chờ và một nút phát.
- **Nút "Chơi nhanh"** dùng kiểu nút phụ. Nút vàng "Tìm kèo" vẫn là hành động chính duy nhất của trang.
- Vị trí đề xuất: giữa mục "Bạn hay giữ sân?" và mục kết "Tối nay đánh không?" **(tự quyết)**. Bố cục và câu chữ đi qua quy trình impeccable (`shape` → dựng → `critique` / `audit` / `polish`), theo `DESIGN.md`.
- Trang chủ không tải mã game hay Three.js.
- Kiểm thử: cập nhật bài E2E của trang chủ (mục hiện ra, nút dẫn đúng địa chỉ, kiểm tra trợ năng bằng axe), đo lại độ nặng của trang trước và sau.

## 8. Tài liệu sản phẩm phải cập nhật

- `docs/specs/DECISIONS.md`, mục mới **D-30**: SÂN NHÀ là phần giới thiệu nằm ngoài hành trình MVP; không gắn tài khoản, không điểm, không bảng xếp hạng, không ảnh hưởng gợi ý kèo. PRD dòng "Gamification beyond the four play badges" và guardrail trong `AGENTS.md` ghi thêm ngoại lệ này. Căn cứ: người dùng yêu cầu game ngày 2026-12-25 và giao quyền tự quyết phần còn lại; câu chữ của D-30 là của người viết thiết kế.
- `docs/ARCHITECTURE_DECISIONS.md`, mục mới **ADR-024**: gói game tĩnh tách riêng trong `src/game`.
- Số D-28, D-29 và ADR-022, ADR-023 đã được dùng trên nhánh `frontend/video-analysis` chưa gộp, nên bỏ qua.

## 9. Để người xây quyết

Cấu trúc tệp trong `src/game`; tần số bước mô phỏng; các hằng số vật lý và ngưỡng nhịp đánh (chỉnh qua chơi thử); cách dựng lưới, bóng đổ và viền nét; cách tổng hợp từng âm thanh; phông chữ cụ thể (miễn đủ dấu tiếng Việt và giấy phép tự do); cách phục vụ `/san-nha/`; công cụ quay video cho Đợt 3; tên nhánh (theo quy ước `<miền>/<mô-tả-ngắn>`).
