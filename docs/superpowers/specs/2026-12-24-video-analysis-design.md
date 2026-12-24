# Spec "Phân tích video": xem lại cách di chuyển từ video trận đấu (thử nghiệm)

Trạng thái: **bản thử nghiệm, 2026-12-24**. Người dùng nêu ý tưởng, yêu cầu làm và thử trước, và bỏ qua vòng hỏi đáp ("bạn tự quyết rồi làm luôn"). Vì vậy mọi mục ghi **(tự quyết)** dưới đây là lựa chọn của người làm, chưa được người dùng duyệt. Quyết định nghiệp vụ: D-28, D-29. Quyết định kỹ thuật: ADR-022, ADR-023.

Cùng ngày, sau khi thử bản đầu, người dùng yêu cầu "làm tiếp phần đường cầu bay". Phần đó là D-29 / ADR-023 và các mục có chữ "đường cầu" dưới đây.

## 1. Ý tưởng của người dùng

Trên trang cá nhân có thêm chức năng phân tích: tải một video trận đấu lên, xem mô phỏng di chuyển trên một sân vẽ, có số đo cho từng người. Đánh đôi thì có bốn điểm ứng với bốn người và đường cầu bay. Dưới sân mô phỏng là thông số từng người; chọn ai thì thấy phân tích lối chơi và điểm cần cải thiện của đúng người đó.

## 2. Bản thử nghiệm làm gì

Hành trình: Trang cá nhân → "Phân tích video" → "Phân tích video mới" → chọn video và thể thức (đôi hoặc đơn) → kéo bốn điểm vào bốn góc sân → chờ máy đọc → trang kết quả.

Trang kết quả có:
- **Sân mô phỏng**: sân vẽ đúng tỉ lệ, mỗi người là một ô vuông đánh số. Nút "Phát" và thanh kéo cho xem lại vị trí theo thời gian; người đang chọn có vệt chấm của 3 giây vừa qua và các ô sáng ở nơi họ đứng nhiều.
- **Thông số từng người**: danh sách người chơi kèm quãng đường. Chọn một người để xem: quãng đường (chỉ tính lúc di chuyển nhanh hơn 0,5 m/giây, để độ rung của khung hình không thành quãng đường), tốc độ khi di chuyển, tốc độ cao nhất, tỉ lệ thời gian sát lưới / giữa sân / cuối sân, bên trái / bên phải, diện tích nửa sân đã tới, và tỉ lệ thời gian máy nhìn thấy người đó.
- **Trái, phải** luôn tính theo sân mô phỏng (máy quay ở phía dưới hình), cho cả hai bên lưới. Với người ở sân xa, đây là bên ngược với tay trái, tay phải của chính họ.
- **Nhận xét** cho người đang chọn, chia ba loại: "Nên thử", "Điểm tốt", "Lưu ý". Mỗi nhận xét trích con số nó dựa vào.
- **Đường cầu**: mỗi cú đánh máy đọc được là một đường chấm vàng nối người đánh với người nhận trên sân mô phỏng, có hình quả cầu bay dọc theo đường đó khi phát lại. Sân hiện cú mới nhất và cú ngay trước nó. Với người đang chọn: số cú đánh nhận ra được, và danh sách các cú của người đó (lúc nào, tới ai, hai người cách nhau bao xa); chọn một cú thì sân dừng ở đúng cú đó. Trang nói rõ đường cầu là ước lượng và thường thiếu cú.
- Đặt tên cho từng người trong video, và xóa kết quả.

## 3. Những gì đã quyết

| Việc | Quyết định | Ai |
| --- | --- | --- |
| Nơi xử lý video | Ngay trong trình duyệt; video không rời máy. Lý do ở ADR-022 | (tự quyết) |
| Đường cầu bay | Có, ở mức "cú đánh nào đi từ ai tới ai". Máy tìm quả cầu bằng chênh lệch giữa các khung hình liên tiếp, không cần bộ nhận diện riêng. Một máy quay không cho biết độ cao của cầu nên đường vẽ là đoạn thẳng nối vị trí hai người, không phải quỹ đạo thật. Chỉ ghi cú nào thấy rõ cả lúc rời người đánh lẫn lúc tới người nhận bên kia lưới; thà thiếu còn hơn đoán | người dùng yêu cầu; cách làm (tự quyết) |
| Nhận xét từ cú đánh | Chưa. Số cú đọc được còn thiếu nhiều nên chưa đủ để nhận xét lối đánh | (tự quyết) |
| Tìm sân trong video | Người dùng đánh dấu bốn góc một lần; chưa tự nhận diện sân | (tự quyết) |
| Nhận xét | Theo luật cố định trên số đo, không dùng mô hình ngôn ngữ; chỉ nói về vị trí và di chuyển | (tự quyết) |
| Lưu kết quả | Trong trình duyệt, theo tài khoản; không lưu video hay hình ảnh nào | (tự quyết) |
| Ai thấy kết quả | Ứng dụng chỉ hiện cho tài khoản đã tạo, trên trình duyệt đó; không hiện trên hồ sơ công khai. Kết quả vẫn nằm trong trình duyệt sau khi đăng xuất, nên trên máy dùng chung, người khác có thể đọc bằng công cụ của trình duyệt | (tự quyết) |
| So sánh giữa người chơi | Không. Số đo không thành điểm, hạng hay huy hiệu, và không đổi trình độ, độ tin cậy hay gợi ý kèo | D-26, D-28 |
| Độ dài video | Từ 3 giây; đọc tối đa 10 phút đầu; dưới 30 giây thì trang kết quả nói rõ nhận xét chưa đủ căn cứ | (tự quyết) |

## 4. Yêu cầu với video

- Máy quay đặt cố định phía sau một đầu sân, càng cao càng tốt, thấy đủ bốn góc sân.
- Video MP4 (H.264), MOV hoặc WebM mà trình duyệt mở được.
- Video có máy quay di chuyển, quay ngang sân, hoặc quay cận cảnh thì không dùng được.

## 5. Luật nhận xét

Ngưỡng nằm trong `src/web/lib/analysis/insights.ts`. Tóm tắt:
- Ở một phần ba cuối sân từ 60% thời gian: "Ở cuối sân nhiều". Sát lưới từ 50%: "Chơi sát lưới nhiều" (đôi, chỉ là lưu ý) hoặc "Đứng sát lưới nhiều" (đơn). Giữa sân từ 45%: "Giữ vị trí giữa sân tốt".
- Ở một nửa sân từ 68% thời gian: "Giữ nửa sân bên …" (đôi) hoặc "Lệch về bên …" (đơn).
- Diện tích nửa sân đã tới dưới 30% (đôi) hoặc 45% (đơn): "Di chuyển trong vùng hẹp"; từ 55% / 70%: "Phủ sân rộng".
- Đôi: đứng song song hoặc trước–sau từ 80% thời gian thì gợi ý đổi đội hình; khoảng cách trung bình tới đồng đội dưới 2,2 m hoặc trên 4,6 m thì nhắc.
- Máy thấy người đó dưới 70% thời gian: "Số liệu của người này kém tin cậy".

## 6. Giới hạn đã đo

Thử với các đoạn đánh đôi quay bằng flycam từ sau sân, có video quay thẳng từ trên xuống cùng lúc để đối chiếu:
- Nửa sân gần máy quay: sai khoảng 0,1 m theo chiều ngang, 0,1–0,6 m theo chiều dọc.
- Nửa sân xa: sai tới khoảng 1 m theo chiều dọc, vì chân người bị lưới che và mỗi điểm ảnh ứng với nhiều mặt sân hơn.
- Trong một đoạn 40 giây, hai người ở sân gần được thấy 99% thời gian, hai người ở sân xa 88–93% (hay che nhau).
- Người đứng ngoài sân: lúc bắt đầu, máy chỉ nhận người đứng trong vạch sân. Nhưng một người đứng yên cách vạch dưới 1 m (ngồi sát biên, người ở sân bên cạnh) vẫn có thể bị bám nhầm khi người chơi thật bị che. Chưa có cách tự sửa.
- Máy tính để bàn đọc một video 1080p gần bằng thời gian thực (40 giây video mất khoảng 50 giây). Điện thoại sẽ chậm hơn; chưa đo.
- Chưa thử với video thật quay bằng điện thoại đặt thấp, sân có người đứng ngoài biên, hoặc sân bên cạnh lọt vào khung hình; chưa thử trên Safari và trên điện thoại.
- Chuyển sang thẻ khác trong lúc máy đang đọc có thể làm chậm hoặc dừng việc đọc; trang có nhắc giữ trang hiện trên màn hình.

Đường cầu, thử trên cùng các đoạn đó:
- Trên ba pha cầu đối chiếu kỹ với video quay từ trên xuống (khoảng 23 cú thật), máy đọc được 12 cú, tức khoảng một nửa. 11 cú khớp bên đánh và bên nhận; 1 cú không chắc đúng. Ba pha còn lại (các pha đánh nhanh sát lưới) gần như không đọc được cú nào, nên tính cả sáu pha thì thiếu hơn một nửa số cú; trang kết quả ghi đúng như vậy.
- Cú bị thiếu là cú mà quả cầu bị người che, bay ra khỏi khung hình (cầu bổng), hoặc chỉ thấy được một đầu.
- Nhìn từ sau sân, người ở sân xa thường đứng ngay phía trên đầu người ở sân gần trong hình, nên có lúc quả cầu ở trong tầm của cả hai. Khi đó máy lấy người có khung gần quả cầu hơn trong hình; nhầm ở đây thường biến cú đánh thành đường bay cùng một bên sân, và đường bay đó bị bỏ.
- Thời điểm bắt đầu và kết thúc một cú có thể lệch vài phần mười giây. Trong một bên sân, máy có thể ghi nhầm sang đồng đội đứng gần. Khi quả cầu tới giữa hai đồng đội, chênh nhau một pixel cũng đổi người nhận: đánh dấu góc sân lệch đi một chút là cùng một video có thể cho ra người nhận khác.
- Lượt dò cầu phát lại video một lần với tốc độ thường: thêm khoảng bằng độ dài video (video 4K 10 giây: lượt tìm người 13 giây, lượt dò cầu 10 giây; video 1080p 40 giây: 53 giây và 39 giây). Máy không theo kịp thì tự phát chậm lại.
- Trình duyệt không cho đọc từng khung hình khi phát (thiếu `requestVideoFrameCallback`) thì bỏ lượt dò cầu; trang kết quả nói rõ là chưa đọc đường cầu. Lượt dò cầu bị gián đoạn, hoặc máy chậm tới mức đọc được chưa tới một nửa số khung hình, cũng cho kết quả "chưa đọc" chứ không phải "không có cú nào".
- Khung hình còn hơn 40 đốm sáng chuyển động ngoài người chơi (sân bên cạnh, đám đông) bị bỏ qua. Đường bay được ghép dần theo từng khung hình, nên video dài 10 phút không làm trang đứng lại ở cuối.
- Chưa thử với video quay bằng điện thoại, nền sáng (tường trắng, cửa sổ), cầu màu vàng, hay hai sân sát nhau cùng có cầu bay.

## 7. Việc để sau

- Điểm rơi của cầu, độ cao và loại cú đánh (bỏ nhỏ, đập, phông): cần cách ước lượng độ cao hoặc một bộ nhận diện riêng.
- Đọc được nhiều cú hơn (nối các đoạn bay bị che, dùng luật "hai bên luân phiên đánh").
- Lưu kết quả theo tài khoản (cần API, bảng và chính sách lưu giữ), gắn một phân tích với một kèo đã chơi.
- Kính lúp khi đánh dấu góc sân trên điện thoại; tự nhận diện sân.
- Nhận xét theo cú đánh và theo từng pha cầu.
- Chạy nhanh hơn bằng nhiều luồng hoặc WebGPU.

## 8. Kiểm thử

- Unit (`src/web/lib/analysis/*.test.ts`): phép chiếu sân, giải mã và lọc khung người, bám người chơi, số đo, luật nhận xét, đóng gói kết quả, và dò cầu (`shuttle.test.ts`: tìm điểm sáng chuyển động, bỏ điểm trên người, nối thành đường bay, chọn ra cú đánh, đóng gói).
- E2E (`src/web/e2e/analysis.spec.ts`, 19 kịch bản; TC17–TC19 là đường cầu): kết quả được gieo sẵn vào trình duyệt; bước đánh dấu góc sân chạy với một đoạn WebM vẽ tay 4 giây (`e2e/fixtures/court.webm`); không chạy bộ nhận diện trên người thật.
- Đã qua một vòng review độc lập; các lỗi tìm được (gán nhầm khi đồng đội bị che, bám nhầm người ngoài sân lúc bắt đầu, người sát lưới bị tính sang bên kia, quãng đường bị cộng độ rung, hai nghĩa trái/phải, video kẹt khi tua) đã sửa và có test.
- Thư viện dò cầu đã được chạy trên khung hình thật xuất từ sáu pha cầu mẫu và so với video quay từ trên xuống; cả hai lượt đọc đã chạy thật trong Chrome trên bốn đoạn video.
- Chạy thật trên video: làm bằng tay với Chrome (xem `src/web/README.md`), chưa có trong CI vì cần tệp video và bộ giải mã H.264.
