# Ghi chú kỹ thuật

Quyết định nền: ADR-024 (`docs/ARCHITECTURE_DECISIONS.md`) và D-30 (`docs/specs/DECISIONS.md`), đổi tên theo D-32: game trước đây tên là SÂN NHÀ, nên mã còn giữ `window.__sanNha`, lớp CSS `sn-` và khóa `sannha.*`.

## Các lớp

| Thư mục | Việc | Được phép dùng |
|---|---|---|
| `src/sim` | Sân, quả cầu, luật, di chuyển, chạm vợt, trận đấu, máy | Chỉ TypeScript thuần. ESLint cấm `three`, `window`, `document` ở đây |
| `src/input` | Bàn phím và cảm ứng → `PlayerInput` | DOM |
| `src/render` | Vẽ một `World` bằng Three.js: `index.ts` (ghép), `camera.ts`, `character/` (dáng và hình nhân vật), `scene/` (sân trường) | `sim`, `three` |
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

`swingWouldReach` trả lời cho từng nút: nút bấm lúc này được nhận ở bước kế, vợt đi qua sau đúng thời gian vung của nút đó, và phép thử tầm với là phép thử ở bước 2. Kiểm thử so từng bước của một đường cầu với kết quả thật của cú bấm. Hàm coi như người chơi đứng yên trong lúc vung; người còn đang chạy có thể trượt ra khỏi tầm.

### Bấm sớm vẫn trúng

Người thật cần khoảng 0,2 giây từ lúc thấy tín hiệu tới lúc ngón tay chạm phím. Lần chơi thử ngày 2026-12-25 đo được: khi vòng báo chỉ sáng lúc vợt *đã* với tới, bấm trễ 0,2 giây sau vòng báo thì hụt 3 lần trong 10 và chỉ 36% là cú sạch. Nên:

- `pressPlan(w, side, action)` (`sim/world.ts`) trả lời: một cú bấm **lúc này** nên được đưa vào trận sau bao lâu, trong giới hạn `EARLY_PRESS` = 0,2 giây. Đó là thời điểm đầu tiên cú đánh đạt "Tốt". Nếu không thời điểm nào đạt, lấy thời điểm lệch nhịp ít nhất; nếu vợt không thể tới cầu trong 0,2 giây, trả về "không".
- `app/assist.ts` giữ cú bấm của **người chơi** đúng chừng đó rồi mới đưa cho trận đấu. Máy không đi qua đây, và mô phỏng không đổi: chỉ có thời điểm trận đấu được báo về cú bấm là dời đi. Bấm quá sớm (ngoài 0,2 giây) vẫn là vung hụt ngay lập tức như trước.
- Cú bấm được giữ dừng ở mép sớm của "Tốt", không nhắm tới "Chuẩn" (bấm ngay lúc vòng sáng thì 16% thành "Chuẩn" do chân còn đang chạy; tự canh nhịp, bấm muộn hơn 0,2 giây, thì 58%).
- Cùng cơ chế đó nhớ giúp một cú bấm ngay trước lúc được giao cầu, hoặc lúc vợt chưa kịp thu về sau cú hụt (tối đa 0,2 giây), thay vì nuốt mất.
- Vòng vàng trên sân đầy lên, và một vòng sáng hiện quanh **chính quả cầu**, khi `pressWouldConnect` trả lời "có": cả bốn nút, bấm lúc này, đều sẽ chạm cầu. Vòng sáng liền một mạch tới khi cầu chạm đất, sớm hơn trước 0,2 giây.

Đo bằng kiểm thử (`tests/assist.test.ts`: chân do máy "Vừa" điều khiển, nút bấm một lần cho mỗi quả, trễ một khoảng cố định sau khi vòng sáng; đối thủ là máy "Dễ"):

| Bấm sau khi vòng sáng | Cú sạch (Chuẩn + Tốt), nút Phông | Hụt, nút Phông | Cú sạch, nút Đập | Hụt, nút Đập |
|---|---|---|---|---|
| ngay lập tức | 98% (96–100) | 0% (0–1) | 98% (94–100) | 0% (0–2) |
| 0,1 giây | 98% (97–100) | 1% (0–1) | 97% (90–100) | 2% (0–5) |
| 0,2 giây | 89% (84–94) | 9% (5–14) | 85% (76–94) | 12% (5–18) |
| 0,3 giây | 69% (62–77) | 26% (19–33) | 60% (48–69) | 30% (22–38) |

Mỗi ô là gộp 12 trận với 12 hạt giống; trong ngoặc là trận thấp nhất và cao nhất. Trước khi sửa, bấm trễ 0,2 giây sau vòng báo cũ chỉ sạch 36–39% và hụt 30–36%. Phần hụt còn lại ở 0,2–0,3 giây là các cú nhanh và thấp: từ lúc vòng sáng tới lúc cầu chạm đất chỉ có khoảng 0,4 giây, không cách giữ nút nào cứu được. Bấm đúp ngay sau khi chính mình đánh trúng thì cú thứ hai bị bỏ qua như trước, không thành vung hụt. **Đây là số đo với "người chơi" giả lập; chưa có người thật thử lại sau khi sửa.**

Cú Chuẩn và Tốt được ngắm cách vạch ít nhất 0,4 m và không gần hơn khoảng 2,2 lần độ tản của chính nó, nên một cú game gọi là "Tốt" chỉ ra ngoài vài lần trong một trăm. Cú giao còn có thêm vạch giao cầu ngắn phía trước.

Vợt gặp cầu ở đúng chỗ cầu đang ở, và hình vẽ đặt đầu vợt tại điểm đó. Nhịp đánh quyết định độ tản của điểm rơi và lực; cú Sớm/Trễ không được kiểm tra có qua lưới hay không.

### Lao người cứu cầu

Thêm ngày 2026-12-25 sau khi chủ dự án chơi thử trên điện thoại và thấy cầu rơi gần lưới rất dễ hụt; chủ dự án đề xuất cho nhân vật "lướt" thêm, như một cú bay người cứu cầu. Đây là thay đổi đầu tiên vào luật mô phỏng kể từ Đợt 1.

Luật (`diveTo` và `DIVE` trong `sim/contact.ts`, dùng trong `sim/world.ts`): lúc bấm đánh, nếu quả cầu sẽ gặp vợt là **cầu thấp** (dưới 0,95 m, tức loại đánh dưới tay) nằm **ngoài tầm với thường** nhưng thân người chỉ cần lao tối đa `DIVE.far` = 1,5 m là tới, thì cú đánh thành cú lao người:

- Trong đúng quãng vung vợt (0,10 đến 0,19 giây), thân người bị ném thẳng tới chỗ mà từ đó quả cầu cách điểm đánh đẹp `DIVE.meetAt` = 0,6 m. Người chơi không điều khiển được trong lúc đó. Tầm cứu cầu thấp tăng khoảng 0,95 m so với trước.
- Cú lao người không bao giờ được "Chuẩn": bấm đúng nhịp thì là "Tốt" (màn hình báo "Cứu cầu!"), lệch nhịp vẫn là "Sớm" hoặc "Trễ". "Chuẩn" vẫn dành cho người chạy tới nơi bằng chân.
- Giá phải trả: sau khi vợt đi qua, dù trúng hay hụt, nhân vật nằm sân `DIVE.lock` = 0,6 giây, không chạy và không vung vợt được (cú với hết tầm thường chỉ khoá chân 0,22 giây). Đối thủ đánh ngay về cuối sân là ăn điểm.
- Không lao qua lưới và không ra khỏi vùng đứng (`BOUNDS`); cầu cao ngang vai trở lên, cầu đã chạm đất và cầu quá xa thì không có cú lao nào, vẫn hụt như cũ.
- Vòng vàng "bấm được" và phần giữ phím bấm sớm (`pressPlan`) tính cả cú lao người, nên vòng sáng lên là bấm sẽ tới cầu. Người chơi không cần phím riêng.
- Với người chơi, cú lao người là lựa chọn cuối, nhưng không bao giờ bị đánh đổi lấy rủi ro. Cú bấm sớm được giữ lại (tối đa 0,2 giây như trước) cho tới lúc đánh được bằng chân. Nếu trong quãng đó một cú lao người cứu được cầu trước khi chân tới, cú bấm chỉ được giữ tiếp khi chân **chắc chắn** tới kịp một cú đánh sạch: tính theo vận tốc hiện tại của nhân vật, và cả khi nhân vật chậm lại còn 60% (`feetArrive`, `SLOWING` trong `sim/world.ts`). Không chắc thì lao ngay ở thời điểm đầu tiên cú lao được "Tốt". Lý do: giữa tầm với (1,15 m) và khoảng cách cho cú đánh sạch (0,7 m) có một dải mà ở đó không còn lao người được nữa nhưng đánh bằng chân thì chỉ được "Sớm"/"Trễ"; giữ cú bấm mà chân không tới kịp là đổi một cú cứu "Tốt" lấy một cú đánh lệch.

Hình: `render/character/pose.ts` hạ hông xuống thấp, ngả thân ra phía quả cầu, duỗi hai chân ra sau và đưa tay còn lại ra trước; giữ nguyên nửa đầu quãng nằm sân rồi đứng dậy. Cú lao ngắn (dưới 0,9 m) chỉ là một bước xoạc sâu. Tiếng giày rít phát ra từ luật có sẵn (dừng gấp).

Máy cũng lao người theo đúng luật đó, vì nó chơi qua cùng một cổng điều khiển. Để mức "Dễ" vẫn dễ, máy có thêm một tham số `dive`: xác suất nó chịu lao người khi không còn cách nào khác (Dễ 0,35, Vừa 0,9); không chịu thì nó bỏ quả đó.

Số đo trên 20 trận máy đấu máy, đánh nhanh 11 điểm, trước và sau:

| Cặp đấu | Số lần chạm cầu mỗi điểm, trước | Sau | Số cú lao người | Mất điểm ngay sau cú lao |
|---|---|---|---|---|
| Vừa với Vừa | 11,45 | 12,19 | 86 trong 371 điểm | 8 |
| Dễ với Dễ | 2,98 | 3,20 | 46 trong 358 điểm | 11 |
| Vừa với Dễ | 3,70 | 4,12 | 30 trong 255 điểm | 8 (Vừa vẫn thắng 20/20) |

Mọi cú lao người của máy đều trúng cầu và đều được "Tốt": máy bấm rất đúng nhịp. **Chưa đo với người chơi thật**: người chơi được lợi bao nhiêu, có thành quá dễ không, là điều chủ dự án cần chơi thử. Chỉnh bằng `DIVE.far` (tầm), `DIVE.lock` (giá phải trả) và `AI[...].dive`.

Số đo với "người bấm theo vòng sáng" (2026-12-28). Đây là người giả lập trong `tests/assist.test.ts`: chân là chân của máy mức Vừa, mỗi quả cầu bấm "Phông" một lần sau khi vòng sáng một quãng trễ, có phần giữ phím bấm sớm; 5 trận, mỗi trận 30 điểm, đấu với máy Dễ. Mỗi ô là: tỉ lệ cú đánh sạch ("Chuẩn" hoặc "Tốt") / tỉ lệ hụt / số điểm thắng trong 150.

| Bấm trễ | Trước khi có lao người | Bấm sớm là lao ngay (bản đầu) | Bây giờ |
|---|---|---|---|
| 0 giây | 98,8% / 0,2% / 125 | 97,6% / 0,5% / 146, lao người 181 trong 843 cú (21%) | 97,5% / 0,4% / 145, lao người 133 trong 790 cú (17%) |
| 0,2 giây | 86,6% / 11,2% / 76 | 99,3% / 0,1% / 148, lao người 57 trong 909 cú | 99,2% / 0,2% / 148, lao người 65 trong 883 cú |
| 0,3 giây | 66,8% / 28,2% / 48 | 97,2% / 2,1% / 130, lao người 80 trong 708 cú | 97,3% / 1,6% / 131, lao người 84 trong 704 cú |

Đọc bảng:

- Các trận này hỗn loạn theo nghĩa toán học: đổi một cú đánh là cả trận đi khác. Chênh lệch dưới khoảng 1 điểm phần trăm, hay vài điểm thắng, giữa hai cột cuối là nhiễu.
- Người bấm **đúng lúc** vòng sáng lao người ở khoảng một phần năm số cú đánh, vì vòng sáng lên ngay khi một cú lao tới được cầu, tức là trước khi chân tới. Bản bây giờ chỉ giảm được từ 21% xuống 17%: nó chỉ đổi cú lao lấy cú đánh bằng chân khi nhân vật đã gần tới nơi. Bấm trễ 0,2 giây (phản xạ thường gặp) thì chỉ còn khoảng 7%.
- Một bản ở giữa (commit `0a574f6`, giữ cú bấm bất cứ khi nào nhân vật đang chạy về phía cầu) giảm được xuống 6%, nhưng lượt soát mã chỉ ra nó biến cú cứu "Tốt" thành cú đánh lệch ở 19 đến 39 trong 54 tình huống chạy chéo hoặc còn xa; bản đó đã bị thay. Muốn giảm tiếp số cú lao của người bấm sớm thì phải đổi luật chứ không phải đổi phần giữ phím: ví dụ cú lao ngắn thì nằm sân ngắn hơn, hoặc vòng sáng chờ thêm khi cầu đang bay tới.
- Hệ quả của chính cú lao người, không đổi giữa các bản: người bấm trễ 0,3 giây trước đây thua máy Dễ (48/150 điểm), nay thắng phần lớn (131/150). Trò chơi dễ hơn hẳn với người phản xạ chậm; có dễ quá không là việc của chủ dự án khi chơi thử.

Giới hạn của số đo này: người giả lập có đôi chân của máy Vừa, tức là luôn đứng đúng chỗ. Cho nó đấu với máy Vừa thì hai bên cứu được gần như mọi quả, mỗi điểm kéo dài khoảng 80 đến 90 lần chạm cầu (trước khi có lao người là 26), và trận không xong trong giới hạn bước của bài đo. Người thật không có đôi chân đó, nên con số này không nói được trận người đấu máy Vừa dài bao nhiêu.

Giới hạn đã biết của phần giữ phím, từ lượt soát mã ngày 2026-12-28:

- Thời điểm trao cú bấm vẫn tính như thể nhân vật đứng yên, như từ trước khi có cú lao người: người đang chạy có thể trôi khỏi cú đánh bằng chân mà phần giữ phím đã thấy trước. Khi có một cú lao người cứu được thì điều này không còn gây hụt, vì cú bấm chỉ được giữ nếu chân đang tới.
- Người đứng đúng chỗ mà bấm **ngay** khi vòng sáng vẫn có thể bị lao người vào quả cầu đang bay tới mình (khoảng 5% số quả), vì cú bấm chỉ được giữ 0,2 giây; bấm trễ 0,1 giây thì không còn.
- Máy khi "không chịu lao người" thì bỏ luôn quả đó, kể cả khi chân nó sau đó tới kịp. Đây là chủ ý cho mức Dễ; mức Vừa cũng mất khoảng một phần mười số quả cần lao theo cách này.

## Máy

Máy chỉ đọc một cú đánh sau độ trễ phản xạ, đoán điểm rơi có sai số (sai số nhỏ dần khi cầu tới gần), chọn điểm đón sớm nhất nó chạy kịp, và bấm nút với sai số thời gian. Dễ và Vừa khác nhau ở bảy con số trong `AI` (`sim/ai.ts`); con số thứ bảy là `dive`, xem "Lao người cứu cầu".

## Nhân vật và chuyển động

Không có tệp mô hình hay tệp chuyển động nào. Mỗi khung hình, `character/pose.ts` tính vị trí từng khớp (toán thuần, có kiểm thử), rồi `character/rig.ts` đặt các khối hình vào giữa các khớp đó.

- **Vợt đi trước, người theo sau.** Đầu vợt lấy từ `sim/swing.ts`, cũng là đường mà mô phỏng dùng để xét chạm cầu, nên vợt vẽ ra luôn ở đúng chỗ quả cầu lúc chạm. Tay không với tới thì cả người dịch đúng phần còn thiếu: bước dài, khuỵu gối hoặc bật nhảy.
- **Tay cầm cách đầu vợt đúng một chiều dài vợt**, dù đầu vợt ở đâu. Cầu ở xa thì bàn tay nằm trên đường từ vai tới đầu vợt; cầu ở gần người (lúc giao cầu, lúc đứng chờ) thì bàn tay hạ xuống, lệch ra ngoài, và vợt chếch lên tới đầu vợt. Kiểm thử đo khoảng cách này ở mọi cú chạm của một trận máy đấu máy: dưới 5 cm.
- **Chân không trượt.** `character/gait.ts` giữ bàn chân đã đặt xuống ở nguyên chỗ cho tới khi nhấc lên; chân nhấc khi tụt lại sau thân, và đáp xuống phía trước. Mỗi lần chân chạm đất là một tiếng bước chân.
- **Đồng hồ của nhân vật là đồng hồ trận đấu**, nên tạm dừng thì đứng yên, chạy nhanh thì theo kịp.
- Lúc cú đập "Chuẩn!" chạm cầu, trận đấu đứng lại 50 ms (`HIT_STOP` trong `app/game.ts`); tắt khi người dùng chọn giảm chuyển động.

Thời gian vung vợt được làm tròn lên cho khớp bước mô phỏng (`windupFor`), để vòng báo "bấm ngay", cú đánh và hình vẽ cùng tính một thời điểm.

## Sân trường

Dựng hoàn toàn bằng mã trong `render/scene/`. Mọi vật đứng yên (dãy lớp, tường rào, ghế đá, xe đạp, thân cây) được gộp thành **một** lưới, màu nằm ở đỉnh (`scene/kit.ts`), nên cả sân chỉ tốn một lệnh vẽ. Nền bê tông, mặt sân sơn, băng rôn và bảng tên là ảnh vẽ bằng canvas lúc mở game. Tán cây, lá cờ và học sinh là lưới riêng vì chúng cử động. Một nguồn sáng mặt trời với một bản đồ bóng 1024.

Máy quay đứng sau người chơi và tự lùi, ngửa lên khi cầu sắp bay khỏi mép trên (`lifted`, `liftFor`, `stepFollow` trong `camera.ts`).

Sau màn hình chính và màn hình chọn là một trận hai máy tự đánh; nó không phát tiếng và không ghi gì.

### Khán giả

Mười lăm học sinh ngồi ghế đá và đứng quanh sân (`scene/crowd.ts`), chia đôi cổ vũ cho hai bên. Mỗi em là ba lưới (thân, đầu, hai tay); chỉ thân đổ bóng để đỡ lệnh vẽ. Đầu luôn quay theo quả cầu, và từ cú đánh thứ sáu của một loạt đánh các em chồm người tới.

Sau mỗi điểm, `sim/reaction.ts` đọc trận đấu và cho ra một `Reaction`: điểm của ai, là cú ăn điểm hay lỗi của đối thủ, và **độ nóng** từ 0 đến 1. Độ nóng tăng theo độ dài loạt đánh, cú đập ăn điểm, tỉ số sát nút cuối ván; điểm kết ván là 0,85 trở lên, điểm kết trận là 1; giao cầu hỏng là thấp nhất (0,15) nhưng không bao giờ bằng 0. Cả hình và tiếng đều lấy từ một `Reaction` này nên luôn khớp nhau.

- Bên thắng điểm: mỗi em một kiểu (nhảy giơ hai tay, vỗ tay, vẫy, đấm tay lên trời), bắt đầu lệch nhau 0,1 đến 0,45 giây, kéo dài 1 đến 2,8 giây tùy độ nóng, 4,6 giây ở điểm kết trận.
- Bên thua điểm: ôm đầu, cúi mặt 1,2 giây; nếu đó là cú ăn điểm sau loạt đánh hay (độ nóng từ 0,6) thì sau đó vỗ tay cho đối thủ.
- Người chọn giảm chuyển động: tay vẫn giơ lên và hạ xuống, nhưng không nhún, không lắc.

## Nhà thi đấu

Sân thứ hai, chọn ở nhóm "Sân" trên màn hình chọn (`Settings.venue`, kiểu `Venue` trong `src/venue.ts`). Mô phỏng không đổi gì: sân chỉ quyết định cái được vẽ và cái được nghe. `render/scene/index.ts` dựng sân trường hoặc nhà thi đấu sau cùng một giao diện `Stage`; máy vẽ tháo sân cũ và dựng sân mới khi `View.venue` đổi (mất một hai khung hình, chỉ lúc đổi). Chọn sân trên màn hình chọn là thấy ngay sân đó sau menu, trước khi vào trận.

Trong `render/scene/arena.ts`: thảm đấu xanh trên nền thảm sẫm hơn (ảnh vẽ bằng canvas), lưới trên cột mảnh, biển quanh sân và mặt trước khán đài chạy chữ "HUYỀN THOẠI SÂN CẦU · BADMINTON HUB" (giải đấu không có thật), bốn màn hình lớn ở góc, giàn đèn treo trên sân, bảng điểm đèn hai mặt cạnh sân (thay bảng phấn). Nhà tối, sân sáng: màu khán đài và áo khán giả được hạ xuống để mặt sân là thứ sáng nhất.

**Trọng tài chính** ngồi ghế cao cạnh cột lưới, ngay giữa sân (z = 0). Đầu quay theo quả cầu; sau mỗi điểm, 0,2 giây sau khi cầu rơi, giơ ngang cánh tay về phía **đầu sân của người vừa thắng điểm** và hạ xuống đúng lúc hết quãng nghỉ sau điểm (`POINT_PAUSE`, 1,6 giây), vì hết ván thì tới lúc đó hai người đã đổi sân (`Stage.react(r, end)`; đầu sân lấy lúc ghi điểm). Đối diện qua lưới là trọng tài giao cầu, bốn góc là bốn trọng tài biên; năm người này ngồi yên. Không ai ngồi sau vạch cuối sân, vì máy quay đứng ở đó. Trong nhà thi đấu không có tiếng còi: điểm được báo bằng tay trọng tài và tiếng khán đài.

**Khán đài** (`render/scene/stands.ts`): bốn dãy quanh sân, 1.990 người, kín 93% chỗ, cứ 14 ghế có một lối đi. Mỗi người là thân, đầu và hai tay, vẽ bằng `InstancedMesh`: ba lưới cho mỗi dãy, tức 12 lệnh vẽ cho cả nhà. Dãy nào không lọt vào khung hình thì không được vẽ: mỗi khung, hộp bao của từng dãy được thử với khung nhìn của máy quay (`Stands.update(time, still, camera)`). Trong trận, dãy sau lưng máy quay (591 người) luôn bị bỏ, còn 1.399 người; trên điện thoại cầm dọc thường không dãy nào được vẽ. Phép thử có sẵn của three (một khối cầu bao cả dãy) không dùng được, vì máy quay đứng lọt trong khối cầu của dãy sau lưng nó; lượt soát mã ngày 2026-12-25 đo ra điều này. Một nửa cổ vũ mỗi bên, chia ngẫu nhiên. Phản ứng lấy từ cùng một `Reaction` như sân trường:

- Điểm nhỏ (độ nóng dưới 0,4): nửa nhà của người thắng điểm vỗ tay tại chỗ.
- Từ 0,4: hai phần ba trong số họ đứng bật dậy giơ tay hoặc vẫy, phần còn lại vỗ tay; mỗi người trễ 0,05 đến 0,6 giây.
- Cú ăn điểm sau loạt đánh hay (từ 0,6) và điểm kết trận: nửa nhà bên kia cũng vỗ tay.
- Điểm kết trận: không ai chỉ vỗ tay, cả nửa nhà đứng dậy 5 giây.
- Giữa hai điểm khán đài đứng yên và không tốn gì: ma trận chỉ được ghi lại trong lúc có phản ứng (tối đa 7,5 giây sau một điểm).

Hai dãy cuối sân đặt lùi ra xa (từ 22,5 m) vì máy quay trên màn hình dọc lùi tới 20 m và cao tới 16 m; kiểm thử `tests/stands.test.ts` kiểm rằng với mọi tỉ lệ màn hình, máy quay không bao giờ nằm giữa khán giả.

### Bốn nhân vật

Thêm hai tay vợt chuyên nghiệp, mang tên **Lý Tông Vỹ** và **Lâm Đan** theo quyết định của chủ dự án (2026-12-25). Chỉ có **tên** là của người thật: thân hình, khuôn mặt, màu áo đều tự vẽ như hai nhân vật đầu, không mô phỏng người thật và cố ý tránh màu áo đội tuyển nào. Tên người thật trên sản phẩm quảng bá cần được chính người đó cho phép; việc này **chưa làm**, chủ dự án đã được báo. Tên nằm ở `CHARACTERS` trong `ui/strings.ts`, đổi một chỗ là xong.

Bốn nhân vật chỉ khác nhau về hình (`render/character/looks.ts`), không khác chỉ số: mô phỏng không biết ai là ai. Hai nhân vật sân trường đấu với nhau, hai tay vợt chuyên nghiệp đấu với nhau (`FOE`); nhân vật nào cũng chơi được ở cả hai sân.

## Âm thanh

Hai nguồn (`audio/sfx.ts`):

- **Tổng hợp tại chỗ bằng Web Audio**: tiếng vợt (đổi theo loại cú đánh trong `SHOT_SOUND` và theo độ chuẩn: cú chuẩn có tiếng ngân, cú lệch nghe đục), bước chân, giày rít khi phanh gấp, cầu chạm lưới, cầu rơi, còi, tiếng bấm nút.
- **Bản thu thật, giấy phép CC0** (`audio/samples/`, nguồn ghi trong `licences.txt`): năm đoạn khán giả và một bản nhạc nền. Lần đầu khán giả và tiếng ve được tổng hợp; chủ dự án nghe thử (2026-12-25) thấy tiếng reo "rất kỳ" và tiếng ve vo ve khó chịu, nên cả hai đã bị bỏ. **Không còn tiếng nền nào tự kêu** ngoài nhạc.

Các bản thu (tổng 2,4 MB) chỉ được tải sau lần chạm hoặc bấm phím đầu tiên, và không tải khi người chơi đang tắt tiếng (bật lại mới tải). Tải hoặc giải mã hỏng thì game chạy tiếp, chỉ thiếu đúng tiếng đó. Tệp được Vite đưa vào `assets/` với đường dẫn tương đối, nên chạy được cả ở `/huyen-thoai-san-cau`.

**Khán giả** lên tiếng sau **mọi** điểm (`sfx.crowd`), chậm hơn tiếng cầu rơi 0,14–0,24 giây, chọn bản thu và độ to theo độ nóng của `Reaction`:

| Độ nóng | Phát gì |
|---|---|
| dưới 0,4 (lỗi, điểm thường) | nhóm nhỏ reo và vỗ tay (3 giây) + trẻ con vỗ tay |
| 0,4 đến dưới 0,75 | cả hội trường học sinh reo, 3,4–4,4 giây + vỗ tay |
| từ 0,75 (loạt đánh hay, điểm kết ván) | hội trường reo to nhất, 4,5–5,2 giây + vỗ tay + lớp trẻ nhỏ reo ở dưới |
| điểm kết trận | hội trường 8,4 giây + trẻ nhỏ 4,5 giây + vỗ tay |

Mọi điểm đều có tiếng "ồ" tiếc nuối của bên thua: to khi là lỗi, nhỏ khi là cú ăn điểm. Mỗi lần phát lệch nhau một chút (bắt đầu ở chỗ khác trong bản thu, nhanh chậm ±4%) để hai điểm liên tiếp không nghe y hệt, và luôn mờ dần ở cuối. Khán giả có 8 tiếng riêng, tách khỏi 24 tiếng của trận đấu, nên tiếng reo không bao giờ cướp mất tiếng vợt.

**Nhạc nền** là một bản piano 72 giây tự nối đầu đuôi, phát vòng suốt từ lúc tải xong. Sau các màn hình chọn nó ở mức 0,16; trong trận hạ xuống 0,065 (`sfx.setScene`) để nằm dưới tiếng vợt và tiếng reo. Nó không tính vào số tiếng của trận đấu. Nút tắt tiếng tắt tất cả, kể cả nhạc; chưa có nút tắt riêng nhạc.

### Âm thanh nhà thi đấu

Mỗi sân có bộ bản thu riêng (`SETS` trong `sfx.ts`). Bộ của nhà thi đấu (sáu tệp, 2,8 MB) chỉ được tải khi nhà thi đấu **lần đầu hiện ra** (chọn ở màn hình chọn là đủ), nên người chỉ chơi sân trường không tải nó; người đang tắt tiếng cũng không tải. `sfx.setVenue` đổi bộ:

- **Nhạc**: một bản nhạc hành động 62 giây tự nối vòng thay bản piano. Bản cũ nhỏ dần rồi dừng, bản mới vào ngay; nếu bản mới chưa tải xong thì bản cũ phát tiếp tới lúc đó, không có khoảng lặng. Nếu bản mới tải lỗi thì bản cũ tắt hẳn (sân im còn hơn phát nhầm nhạc của sân kia), và các tệp còn thiếu được tải lại ở lần đổi sân hoặc đổi cảnh (menu, trận) kế tiếp. Mức 0,135 sau menu và 0,08 trong trận, đo ra ngang với sân trường.
- **Tiếng rì rầm** của khoảng một nghìn người, phát vòng suốt lúc nhà thi đấu đang hiện, nhỏ hơn sau menu. Đây là tiếng nền duy nhất tự kêu trong game, và chỉ có ở nhà thi đấu. Chủ dự án từng chê tiếng ve ở sân trường; tiếng này là bản thu người thật và nằm dưới nhạc, nhưng **chưa được nghe duyệt**. Tắt bằng cách đặt `MURMUR_LEVEL` về 0.
- **Khán đài** sau mỗi điểm:

| Điểm | Phát gì |
|---|---|
| lỗi của đối thủ | tiếng "ồ" của sân vận động (2,4 giây) + vỗ tay lịch sự 2,5–4,5 giây |
| cú ăn điểm | cả nhà reo 3–7 giây, to dần theo độ nóng, + vỗ tay |
| từ 0,75 (loạt đánh hay, điểm kết ván) | thêm một lớp khán đài sân vận động 5,5 giây ở dưới |
| điểm kết trận | khán đài sân vận động 14 giây + cả nhà reo + vỗ tay |

Không có tiếng còi trong nhà thi đấu. Đo như trên, trong nhà thi đấu: nền (nhạc + rì rầm) trung bình −29,6 dB sau menu và −30,9 dB trong trận; phản ứng từ −24,7 dB (giao cầu hỏng) lên −17,4 dB (loạt đánh hay) và −15,9 dB (điểm kết trận, 14 giây); đỉnh cao nhất −0,5 dB, không mẫu nào chạm trần. Cũng là số đo, không phải nghe thử: các bản thu đến từ bốn nơi khác nhau (nhà thi đấu trường học, nhà hát, hai sân vận động), ghép lại có liền thành một khán đài hay không thì phải nghe mới biết.

Trước loa có một bộ hạn mức (`DynamicsCompressor`) để cú đập, còi và tiếng reo trùng nhau không bị vỡ tiếng. Khi trang bị ẩn (đổi tab, khóa màn hình), toàn bộ âm thanh dừng, kể cả nhạc, và không tiếng nào được xếp hàng chờ.

Đo bằng cách thu lại đầu ra trong Chromium (2026-12-25, nhạc đang phát ở mức trong trận): nhạc trung bình −30 dB trong trận và −25 dB ở màn hình chọn (đo ở mức 0,10 và 0,26; sau đó chủ dự án nghe thấy hơi to nên đã hạ xuống 0,065 và 0,16, tức khoảng −34 dB và −29,5 dB theo tính toán, chưa đo lại); cú đập chuẩn đạt đỉnh −2 dB; tiếng reo trung bình từ −22,5 dB (giao cầu hỏng) lên −17,4 dB (loạt đánh hay) và −17,3 dB kéo dài 8 giây (điểm kết trận); trường hợp nặng nhất (đập + cầu rơi + còi + reo cùng lúc) đỉnh −1,9 dB, không mẫu nào chạm trần. **Đây là số đo, không phải nghe thử**: bản thu là tiếng người thật nên không còn "giả", nhưng nhạc có hợp không, tiếng reo có to quá hay lặp lại gây chán không thì phải người nghe mới biết. Chỉnh ở `MUSIC_LEVEL`, `CROWD_LEVEL` và các hệ số trong `crowd()`.

## Hiệu năng

Đo bằng `npx playwright test perf --workers=1` ngày 2026-12-25, trận hai máy tự đánh 30 giây, Chromium không cửa sổ, card **Intel UHD Graphics 770** (card tích hợp):

| Khung | Trung bình | 1 % khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|
| 1920×1080, tỉ lệ điểm ảnh 1 | 16,8 ms | 16,8 ms | 337 | 91 nghìn |
| 390×844, tỉ lệ điểm ảnh 2 | 16,7 ms | 16,8 ms | 314 | 81 nghìn |

Nhà thi đấu, đo lại cùng cách ngày 2026-12-25 (sân trường đo lại cùng lượt cho kết quả như bảng trên):

| Khung | Trung bình | 1 % khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|
| 1920×1080, tỉ lệ điểm ảnh 1 | 17,0 ms | 33,3 ms | 337 | 176 nghìn |
| 390×844, tỉ lệ điểm ảnh 2 | 16,7 ms | 16,8 ms | 325 | 101 nghìn |

Đây là số đo sau khi bỏ vẽ các dãy ngoài khung hình (trước đó là 229 và 227 nghìn tam giác, vì dãy sau lưng máy quay vẫn bị vẽ). Ở lượt đo này máy đang chạy việc khác, nên dòng 1920×1080 có vài khung bị rớt (1 % chậm nhất là 33 ms); lượt đo trước, khi máy rảnh, là 16,8 ms với nhiều tam giác hơn. Nhà thi đấu nhiều gần gấp đôi số tam giác của sân trường trên màn hình ngang (1.399 khán giả, mỗi người chừng 90 tam giác) nhưng số lệnh vẽ như nhau. Tức là giữ được 60 khung hình mỗi giây, bị chặn bởi tần số màn hình. Số lệnh vẽ và tam giác tính cả lượt vẽ bóng. Phần lớn lệnh vẽ là hai nhân vật (mỗi khối hình một lưới, cộng viền). **Chưa đo trên điện thoại thật nào.** Nếu khung hình chậm kéo dài, game tự giảm số điểm ảnh, rồi tắt bóng mặt trời (`render/quality.ts`). Nếu giảm mà khung hình không nhanh hơn ít nhất 10% thì đó là màn hình tự chậm (điện thoại bật tiết kiệm pin chỉ vẽ 30 khung hình mỗi giây): game trả lại mức cũ và thôi không thử nữa.

## Điều chỉnh cảm giác

Những con số nên thử trước khi sửa mã: `MOVE` (tốc độ, gia tốc), `WINDUP`, `REACH`, `GRADE_WINDOW`, `SPREAD`, `SHOTS` (độ sâu, góc, lực từng cú), `AI`.

## Hướng thiết kế giao diện

Giao diện game là một thế giới riêng, không dùng `DESIGN.md` của ứng dụng tìm kèo: bảng điểm lật tay và biển hiệu sơn tay. Ba màu: xanh mực `#14261f`, giấy kem `#f4ecd6`, vàng núm cầu `#f2c230`. Hai phông dùng chung với sản phẩm: Barlow Condensed (tiêu đề, số) và Be Vietnam Pro (chữ thường). Biển hiệu trong hai sân được vẽ một lần bằng Barlow Condensed, nên `main.ts` chờ phông này (tối đa 1,5 giây) rồi mới dựng sân; `fitLettering` (`render/look.ts`) thu nhỏ chữ khi tên dài hơn tấm biển. Vàng dành cho hành động chính và người đang giao cầu.

## Lưu trên máy người chơi

Hai khóa `localStorage`, đều là tùy chọn, không phải điểm số: `sannha.guideSeen` (đã xem hướng dẫn) và `sannha.muted` (tắt tiếng).

## Khác với bản thiết kế

Mục 5.5 của thiết kế tả đầu vợt là một khối cầu quét theo cung vung và chỉ tính chạm khi cung đó cắt đường cầu. Mã làm gọn hơn: tới thời điểm vợt đi qua, cầu nằm trong tầm với quanh "điểm đẹp" thì là chạm, và đường vung (`sim/swing.ts`) được dựng đi qua đúng điểm đó. Vì game vốn tự chọn cung vung đi qua quả cầu khi người chơi đứng trong tầm, hai cách cho cùng kết quả với người chơi; cách này ít chỗ sai hơn.

## Giới hạn đã biết ở Đợt 2a (nhà thi đấu)

- Cú lao người cứu cầu chưa có ai chơi thử; các con số (1,5 m, 0,6 giây) đặt theo số đo máy đấu máy. Nó áp dụng cho mọi quả cầu thấp, không riêng gần lưới, nên đỡ cú đập ở xa thân cũng dễ hơn trước. Không có tiếng riêng cho cú ngã, và khán đài không phản ứng riêng với một pha cứu cầu.

- Tên hai tay vợt chuyên nghiệp là tên người thật, dùng theo quyết định của chủ dự án; chưa xin phép ai. Xem "Bốn nhân vật".
- Âm thanh nhà thi đấu chưa ai nghe: nhạc có đủ "gay cấn" không, tiếng rì rầm có gây khó chịu không, chỗ nối vòng của nhạc và của tiếng rì rầm có nghe ra không. Hai bản dự phòng cho nhạc đã kiểm giấy phép CC0: Freesound 331878 (furbyguy, guitar synth, 48 giây) và 877282 (harrisonlace, trống dồn, 51 giây; dựng bằng một thư viện trống thương mại nên tôi không chọn).
- Chủ dự án đã chơi thử nhà thi đấu trên máy tính và trên một điện thoại ngày 2026-12-25 và nói ổn; không có số đo khung hình nào từ điện thoại đó. Nếu một máy chậm vì khán đài thì `render/quality.ts` không giúp được: nó chỉ giảm điểm ảnh và tắt bóng, còn khán đài là chi phí đỉnh hình. Khi đó: giảm `FULL`, số hàng trong `BANKS`, hoặc số cạnh của hình khán giả trong `stands.ts`.
- Trên điện thoại cầm dọc, máy quay nhìn chúc xuống nên gần như không thấy khán đài trong trận; chỉ nghe thấy. Cầm ngang thì thấy.
- Bốn nhân vật chỉ khác hình, không khác lối đánh. Hai tay vợt mới chưa có động tác riêng nào.
- Khán giả giữa hai điểm ngồi yên hoàn toàn; đầu không quay theo cầu như học sinh ở sân trường.
- Đoạn phim trên trang chủ vẫn là sân trường cũ.
- Mỗi lần đổi sân trên màn hình chọn, sân cũ bị tháo và sân mới dựng lại (vài chục mili giây trên máy bàn; chưa đo trên điện thoại). Sân cũ trả lại hết những gì nó tạo, kể cả bản đồ bóng của đèn (`e2e/smoke.spec.ts` đếm số hình và số ảnh card đồ hoạ đang giữ trước và sau hai lần đổi sân).
- Bấm "Đánh lại" ngay sau điểm kết trận thì trận mới bắt đầu trong lúc khán đài còn đứng reo (tới 14 giây tiếng, gần 6 giây hình). Sân trường cũng vậy. Đổi sang sân khác thì tiếng của sân cũ tắt ngay.
- Dòng nối trong `render/index.ts` đưa đầu sân của người thắng cho trọng tài (`courtEnd(w, e.to)`) không có kiểm thử riêng: kiểm thử đơn vị không dựng được bộ vẽ WebGL. `tests/arena.test.ts` kiểm tay trọng tài theo đầu sân được đưa vào, `courtEnd` có kiểm thử ở phần mô phỏng.
- Hai bản nhạc đã giải mã chiếm khoảng 45 MB bộ nhớ nếu người chơi xem cả hai sân.

## Giới hạn đã biết ở Đợt 1b

- Cảm giác điều khiển chưa có người thật thử. Chưa chạy trên điện thoại thật và trình duyệt trong ứng dụng (Zalo, Facebook).
- Âm thanh mới (bản thu khán giả, nhạc nền) chưa được chủ dự án nghe lại: các mức to nhỏ đặt theo số đo, kiểm thử chỉ xác nhận phát đúng bản thu, đúng độ dài và mức, không xác nhận nghe có hay không. Sửa lỗi tiếng trên iOS mới dựa trên đọc tài liệu.
- Bản nhạc sau khi giải mã chiếm khoảng 25 MB bộ nhớ (72 giây, hai kênh). Chưa đo trên điện thoại yếu; nếu nặng, đổi sang phát bằng thẻ `<audio>` hoặc bản một kênh.
- Các bản thu là bản nghe thử MP3 của Freesound (bản gốc cần tài khoản để tải), nên chất lượng ở mức 128–190 kb/s.
- Chưa làm trong số các phát hiện của lần chơi thử 2026-12-25: một nút duy nhất (chỉ bỏ nhỏ hoặc chỉ đập) vẫn thắng máy "Vừa"; cú hất gần lưới đánh sạch vẫn có lúc vướng lưới; biển báo điểm che người chơi phía xa và che chữ "HỤT"; cầu bay cao có lúc ra khỏi khung hình dọc; trên điện thoại cầm dọc không thấy khán giả nào trong khung; máy quay màn hình kết quả thấy người thắng từ bên hông.
- Sau mỗi điểm, người chơi hiện ngay ở vị trí giao cầu, chưa có đoạn đi bộ về chỗ.
- Nhân vật ghép từ khối hình, không có ngón tay, và mặt là ảnh vẽ đổi theo bốn trạng thái.
- Hai nhân vật tốn khoảng 300 lệnh vẽ; chưa gộp lại vì máy đo được vẫn dư sức, nhưng đây là chỗ đầu tiên cần làm nếu điện thoại yếu bị chậm.
- Khoảng đứng lại 50 ms ở cú đập chuẩn và tiếng giày rít chưa có kiểm thử tự động.
- Trên màn hình kết quả, người thắng đứng yên một tư thế vì trận đấu đã dừng.
- Máy bấm đánh trễ một bước mô phỏng (1/120 giây) so với vòng báo "bấm ngay"; nhỏ hơn nhiều so với độ lệch cố ý của máy nên chưa sửa.
- Độ tương phản của chữ trên màn hình tiêu đề mới được tính từ CSS, chưa đo trong trình duyệt.
- Với người chọn giảm chuyển động, sau màn hình tiêu đề là sân trường đứng yên, không có trận đấu nền.
