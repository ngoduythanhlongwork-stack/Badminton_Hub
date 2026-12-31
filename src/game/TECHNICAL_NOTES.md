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

### Nút nào ra cú đó (Đợt 2b, 2026-12-30)

Chủ dự án chơi thử và thấy bấm một nút mà ra cú của nút khác. Đo lại thì đúng ở ba chỗ, và cả ba đều do luật cũ cố ý làm:

| Bấm | Cầu ở đâu | Trước | Nay |
|---|---|---|---|
| Đập | thấp hơn 1,2 m | hất cầu, đỉnh 5 đến 12 m | đánh ngang |
| Ngang | thấp hơn 0,9 m | hất cầu, đỉnh 5 đến 11 m | đánh ngang |
| Ngang | cao 1 đến 1,8 m, đứng cách lưới từ 5 m trở ra | bay vồng: đỉnh 3,3 đến 4,3 m, bay 1,4 đến 1,7 giây | đỉnh không quá 2,5 m, qua lưới cao không quá 1 m, bay 1,0 đến 1,2 giây |

Bỏ nhỏ đo ra vẫn đúng là bỏ nhỏ ở mọi vị trí khi đón cầu dưới 2,3 m (đỉnh không quá 2,4 m, rơi cách lưới 2 m), nên không đổi. Chủ dự án có nhắc "bỏ nhỏ mà lại phông"; phép đo không tái hiện được trường hợp đó.

Luật nay (`resolveShot` trong `sim/contact.ts`): chỉ nút Phông cho ra hai cú cao (phông, hất cầu); Bỏ nhỏ cho ra hai cú nhẹ; Ngang luôn là đánh ngang; Đập là đập khi cầu cao từ 2 m, thấp hơn là đánh ngang (cùng một cú với nút Ngang). Để cú đánh ngang thật sự thấp ở mọi chỗ, có bốn thay đổi:

- **Cầu vướng lưới** (`solveLaunch`, `sim/ballistics.ts`): thay vì giảm lực theo từng nấc rồi thôi, đường bay được nâng lên 8° một lần cho tới khi qua lưới, rồi chia đôi ba lần giữa góc vừa qua và góc ngay dưới nó (chính xác khoảng 1°), lực chỉ vừa đủ tới điểm rơi. Kết quả là đường thấp nhất còn qua được lưới. Góc cao nhất là 86°.
- **Cầu bay vồng** (`flatten`, chỉ cú đánh ngang có): cú nào phải đánh lên mà qua lưới cao hơn 0,5 m thì được thêm lực, tối đa 44 m/s lúc rời vợt, cho tới khi hết vồng. Mức đó thấp hơn cú đập (46 m/s), nên từ cuối sân cú đập vẫn là cú nhanh nhất. Cú đánh xuống từ trên cao thì giữ lực thường 34 m/s, nếu không nó thành cú đập.
- **Vét cầu sát lưới** (`DIG` trong `shotTarget`): cú đánh ngang vét từ sát sàn ngay trước lưới không thể vừa thấp vừa sâu, vì phải leo dốc mới qua lưới. Dốc vừa thì điểm rơi rút về giữa sân (3 m sau lưới); dốc gắt (ví dụ cầu cao 0,3 m, cách lưới từ 0,45 m trở vào) thì chỉ còn 1,2 m sau lưới, gần như một cú đẩy qua lưới, và hướng lên/xuống đang giữ không còn tác dụng.
- **Đánh từ cuối sân** (`DRIVE_RUN`): với lực của cú đánh ngang, cầu không bay thấp được quá khoảng 11 m (ở 11,5 m nó đã vồng lên 3 m). Điểm rơi được kéo lại để quãng bay không quá 10,8 m, tính sau khi đã cộng độ lệch của cú đánh, nên đứng ở vạch cuối sân thì cầu rơi cách lưới chừng 3 m thay vì 5,7 m, đánh chéo sân thì ngắn hơn nữa.

Kiểm thử bay thử mọi cú đánh ngang trên lưới điểm: cao 0,3 đến 2,8 m, cách lưới 0,35 đến 7,9 m, từ giữa sân và từ sát biên, với cả chín hướng bấm. Tất cả qua lưới, rơi trong sân, đỉnh không quá 2,9 m (hoặc 0,6 m trên điểm chạm nếu điểm chạm cao hơn 2,3 m).

**Còn lại, chưa sửa được:** cầu thấp hơn 0,9 m mà cách lưới chưa tới 0,25 m thì hình học không cho đường nào thấp: cú đánh ngang vọt lên 3 đến 6 m rồi rơi cách lưới chừng 1 m. Cầu sát sàn cách lưới 0,1 m thì vướng lưới. Bấm Phông hoặc Bỏ nhỏ ở đó mới là cú hợp.

**Chi phí tính đường bay.** Mỗi lần vợt chạm cầu, `solveLaunch` bay thử nhiều đường để tìm vận tốc ban đầu, ngay trong bước mô phỏng đó. Trên `main` các cú nhẹ (bỏ nhỏ, bỏ nhỏ sát lưới, giao ngắn) thử lần lượt tới 46 góc, mỗi góc 22 lần bay. Nay chỉ thử mỗi góc thứ năm rồi lùi lại tìm góc thấp nhất; các lần bay thử không còn ghi lại đường đi. So với mã cũ trên 10.935 trường hợp (ba cú nhẹ, điểm chạm và điểm rơi khắp sân): vận tốc ra **giống hệt**, thời gian tính trung bình còn khoảng một nửa (2,0 → 1,0 ms trong Node). Phông, hất cầu và giao cao cũng giống hệt. Cú đánh ngang tốn khoảng 0,9 ms (trên `main` khoảng 0,4 đến 1 ms, khi nó chỉ là một lần tìm góc; bản nháp đầu của đợt này tốn hơn 4 ms, người soát mã đo ra và nó được viết lại). Cả bộ kiểm thử đơn vị chạy 13–18 giây thay vì 25 giây.

Hệ quả đo được, hai máy mức Vừa đấu nhau 10 phút, ba hạt giống: một loạt đánh trung bình 9,5 đến 10,1 lần chạm (trên `main` 10,5 đến 13,3), 34 đến 51 cú đánh ngang (trước 7 đến 24), 23 đến 44 cú đập (trước 18 đến 23); 73 đến 89 % số điểm kết thúc bằng cầu rơi trong sân, phần còn lại là cầu vướng lưới hoặc ra ngoài. Máy Vừa thắng máy Dễ cả 18 ván trong ba lượt 10 phút.

**Bỏ nhỏ bấm lệch nhịp** (`mishitPace` trong `sim/contact.ts`). Lần chơi thử mù thứ hai đo được: cú bỏ nhỏ bấm trễ rúc lưới 11 trên 20 lần, trong khi ba nút kia chỉ 2 trên 12 đến 15 lần. Lý do: cú lệch nhịp nào cũng bị bớt tới một phần năm lực, mà cú nhẹ vốn được tính cho vừa đủ qua mép lưới. Đo trên lưới điểm: 46 % cú bỏ nhỏ lệch nhịp không qua lưới, ba nút kia 4 đến 5 %. Nay cú nhẹ lệch nhịp chỉ đổi lực trong khoảng 92 đến 106 %: còn 9 % không qua lưới, và vẫn bị phạt bằng điểm rơi lệch (như mọi cú lệch nhịp). Điểm rơi của mọi cú, kể cả cú lệch nhịp, giờ không bao giờ gần lưới hơn 0,3 m: trước đây một cú bỏ nhỏ sát lưới lệch nhịp có thể bị nhắm vào chính phần sân mình. Đây có thể là điều chủ dự án gặp khi nói "bỏ nhỏ mà lại phông" (một cú bỏ nhỏ trễ từ sát sàn vọt lên 3 m rồi rơi lại bên mình); **chưa được chủ dự án xác nhận.**

### Nhảy đập

Không có nút nhảy. Bấm Đập mà lúc vợt đi qua cầu còn cao từ 2,7 m thì cú đánh được chơi trên không (`liftFor`, `JUMP` trong `sim/contact.ts`; `Stroke.lift`). Mô phỏng chỉ đổi năm thứ: điểm đẹp của cú vung cao thêm 0,3 m (2,75 m), tầm với cao nhất thêm 0,3 m (3,35 m), cầu rời vợt nhanh hơn 6 %, tiếp đất xong chân bị giữ 0,18 giây, đánh trúng hay hụt cũng vậy, và quãng giữ chân đó thay cho quãng giữ chân của một cú với xa (`LUNGE_LOCK`). Người đứng dưới đất với tới 3,05 m, nên từ 2,7 đến 3,05 m cú nhảy là để đón cầu sớm và cao hơn, trên 3,05 m thì không nhảy là hụt. Phần hình không cần hoạt ảnh mới: thân người vốn được nâng lên đúng bằng đoạn tay còn thiếu để vợt tới cầu.

Vòng báo bấm và cú bấm được giữ lại (`pressPlan`) dùng chung phép thử này, nên bấm Đập theo vòng sáng dưới một quả phông cao thì gần như luôn thành nhảy đập. Máy cũng nhảy: khi đã chọn đập, nó tìm điểm đón cao tới 2,8 m thay vì 2,5 m; đo được từ một phần ba đến một nửa số cú đập của máy là nhảy đập.

### Sau lần chơi thử mù thứ hai (Đợt 2c, 2026-12-31)

Sáu chỗ lần chơi thử đó chê (`QA_REPORT.md`), và cách sửa. Chưa có người nào chơi lại sau khi sửa; số đo là từ kiểm thử và máy đấu máy.

- **Bấm trễ với cầu thấp** (69 trên 97 cú vung hụt là bấm khi cầu đã dưới 0,8 m). Trước đây vợt luôn tới sau đúng một quãng vung (0,10 đến 0,19 giây tùy nút), lúc đó cầu đã nằm trên sàn. Nay nếu vung đủ thì cầu đã xuống dưới 8 cm, vợt được **vẩy** tới sớm hơn, ngắn nhất 0,05 giây sau khi bấm, lúc cầu còn trên sàn 8 cm (`FLICK`, `strikeAt` trong `sim/world.ts`). Cú vẩy là cú cứu: không bao giờ được "Chuẩn", và không kèm lao người (0,05 giây không đủ để ném người đi 1,5 m). Vòng báo bấm và cú bấm được giữ lại coi cú vẩy là đường cùng, như cú lao người: chỉ dùng khi không còn cú đánh đủ nhịp nào. Cầu rơi cỡ 6,5 m/giây thì bấm lúc cầu còn 0,5 m vẫn cứu được; còn 0,2 m thì không.
- **Cầu rơi ngay sau lưng** (2 lần vung hụt). Nguyên nhân: cầu xuống quá thấp cho cú vung trên đầu (dưới 1,85 m) thì thuộc cú vung ngang, mà điểm đẹp của cú vung ngang nằm trước mặt, lệch phải 0,75 m; cầu ở ngay sau gót chân cách điểm đó hơn 1 m, quá tầm. Nay điểm đẹp của cú vung ngang trượt lùi theo quả cầu, tới 0,3 m sau chân (`SIDE_BEHIND`, `idealPoint` trong `sim/contact.ts`). Trên lưới thử (hai độ dốc, cầu rơi 0 đến 0,4 m sau chân, lệch ngang ±0,3 m, bấm ở sáu độ cao) Ngang và Đập không còn hụt quả nào. Cú đón sau chân là cú cứu, không bao giờ được "Chuẩn"; cầu ở trước chân thì điểm đẹp đứng yên như cũ, nên nhịp bấm của cú vung ngang thường không đổi. Bấm Ngang khi cầu còn trên đầu mà sẽ rơi cách sau chân 0,8 m thì vẫn hụt: đó là đứng sai chỗ.
- **Nhảy đập bấm sớm chỉ được "Tốt".** Khi nhảy, điểm đẹp không còn là một độ cao (2,75 m) mà là một dải cao 0,35 m phía trên nó (`JUMP.band`): đón cầu ở 2,75 hay 3,1 m đều "Chuẩn" như nhau.
- **Hất cầu treo gần 3 giây.** Cú hất trước đây luôn rời vợt ở 58°, từ cuối sân phải bay cao 11 đến 12 m. Nay góc giảm dần theo khoảng cách tới lưới, từ 58° ở 1,5 m xuống 44° từ 5,5 m (`deep` trong `LaunchSpec`): từ mọi chỗ trên sân cầu rơi xuống trong chưa tới 2,5 giây, cao nhất chưa tới 8 m, vẫn qua đầu người đứng trên lưới (trên 3,4 m ở vạch giao cầu bên kia). Kiểm thử mới cũng bắt được một lỗi có từ trước: hất cầu khi cầu thấp và cách lưới chưa tới 1 m thì cầu rúc lưới, vì 58° không đủ dốc; nay cú hất được nâng góc từng nấc 4° cho tới khi qua mép lưới 15 cm (`margin`), giữ nguyên lực đánh của góc thường, nên cầu rơi ngắn hơn (từ sát lưới, cầu sát sàn: chỉ 0,7 m sau lưới) thay vì bay tới cuối sân. Bản đầu của chỗ sửa này giữ điểm rơi và tăng lực, làm cầu rời vợt 140 m/giây, lên 14 m và treo 3,5 giây; lượt soát mã độc lập bắt được.
- **Máy mức Dễ quá yếu.** Xem "Máy".
- **Thẻ hướng dẫn trên điện thoại cầm ngang** che phần sân bên trái và thiếu dòng về chọn điểm rơi. Khi chơi bằng cảm ứng trên màn hình thấp (dưới 520 điểm ảnh), thẻ bỏ hai dòng "ngón trái, ngón phải" (các nút trên màn hình đã nói điều đó), hẹp còn 226 điểm ảnh và hiện cả hai dòng mẹo. Đã xem ảnh chụp ở 740×360 và 844×390: thẻ nằm ngoài mép sân.

Hệ quả đo được với "người bấm theo vòng sáng" (chân của máy Vừa, mỗi quả bấm một nút, trễ 0,25 giây sau khi vòng sáng; 8 trận tới 11): gặp máy Dễ, tỉ số gộp từ 88–4 thành 88–11 và một loạt đánh từ 4,6 lên 8,3 lần chạm; gặp máy Vừa, từ 88–41 thành 88–30 và từ 9,3 lên 16 lần chạm. Tức là máy Vừa không khó hơn với người chơi, nhưng các loạt đánh dài hơn rõ, vì cả hai bên ít hụt hơn. Hai máy Vừa đấu nhau: 15 lần chạm mỗi loạt (trước là khoảng 10).

## Máy

Máy chỉ đọc một cú đánh sau độ trễ phản xạ, đoán điểm rơi có sai số (sai số nhỏ dần khi cầu tới gần), chọn điểm đón sớm nhất nó chạy kịp, và bấm nút với sai số thời gian. Dễ và Vừa khác nhau ở bảy con số trong `AI` (`sim/ai.ts`); con số thứ bảy là `dive`, xem "Lao người cứu cầu".

Mức Dễ được chỉnh lại ngày 2026-12-31. Trong lần chơi thử mù thứ hai nó vung hụt hơn một phần tư số cú (5 đến 16 cú mỗi trận) và thua 11–0. Nay nó thua vì chọn cú và chọn hướng kém (hai con số `aimError`, `blunder` giữ nguyên), không phải vì đánh hụt: phản xạ 0,42 → 0,35 giây, sai số đoán điểm rơi 0,6 → 0,38 m, sai số nhịp bấm 0,075 → 0,052 giây, tốc độ chạy 80 → 86 % tốc độ tối đa, chịu lao người 35 → 45 % số lần. Đo máy Dễ gặp máy Vừa, 8 trận tới 11: vung hụt từ 27 % xuống 10 % số cú, thua cả 8 trận đó, tỉ số gộp 37–89 (với năm trận khác, lượt soát mã thấy Dễ thắng được một trận) (trước là 10–66 trong 6 trận). Kiểm thử `tests/levels.test.ts` giữ hai điều đó: Dễ vung hụt dưới 18 %, và vẫn thua Vừa.

## Nhân vật và chuyển động

Không có tệp mô hình hay tệp chuyển động nào. Mỗi khung hình, `character/pose.ts` tính vị trí từng khớp (toán thuần, có kiểm thử), rồi `character/rig.ts` đặt các khối hình vào giữa các khớp đó.

- **Vợt đi trước, người theo sau.** Đầu vợt lấy từ `sim/swing.ts`, cũng là đường mà mô phỏng dùng để xét chạm cầu, nên vợt vẽ ra luôn ở đúng chỗ quả cầu lúc chạm. Tay không với tới thì cả người dịch đúng phần còn thiếu: bước dài, khuỵu gối hoặc bật nhảy.
- **Tay cầm cách đầu vợt đúng một chiều dài vợt**, dù đầu vợt ở đâu. Cầu ở xa thì bàn tay nằm trên đường từ vai tới đầu vợt; cầu ở gần người (lúc giao cầu, lúc đứng chờ) thì bàn tay hạ xuống, lệch ra ngoài, và vợt chếch lên tới đầu vợt. Kiểm thử đo khoảng cách này ở mọi cú chạm của một trận máy đấu máy: dưới 5 cm.
- **Chân không trượt.** `character/gait.ts` giữ bàn chân đã đặt xuống ở nguyên chỗ cho tới khi nhấc lên; chân nhấc khi tụt lại sau thân, và đáp xuống phía trước. Mỗi lần chân chạm đất là một tiếng bước chân.
- **Đồng hồ của nhân vật là đồng hồ trận đấu**, nên tạm dừng thì đứng yên, chạy nhanh thì theo kịp.
- Lúc cú đập "Chuẩn!" chạm cầu, trận đấu đứng lại 50 ms (`HIT_STOP` trong `app/game.ts`); tắt khi người dùng chọn giảm chuyển động.

Thời gian vung vợt được làm tròn lên cho khớp bước mô phỏng (`windupFor`), để vòng báo "bấm ngay", cú đánh và hình vẽ cùng tính một thời điểm.

### Đợt nâng hình ảnh (2026-12-28)

Chủ dự án chấm bản trước 4 điểm và muốn 7–8, với điều kiện đi kèm: **chơi phải mượt ít nhất như trước**. Mô phỏng, luật và cách nhận phím không đổi một dòng; mọi thay đổi nằm trong `render/`.

**Vẽ giữa hai bước mô phỏng.** Trận đấu chạy 120 bước mỗi giây, màn hình thì 60, 90, 120 hay 144 lần, nên một khung hình hiếm khi rơi đúng vào một bước. Trước đây hình được vẽ ở bước gần nhất, nên trên màn hình 144 Hz có khung lặp lại vị trí cũ rồi khung nhảy gấp đôi. Giờ `render(w, alpha, view)` vẽ ở thời điểm `w.time + alpha × DT`: người chơi được đẩy tới theo vận tốc, quả cầu lấy từ `shuttleAt`, và đồng hồ của nhân vật cũng là thời điểm đó (`stepAnimator(…, ahead)`). Mô phỏng không bị đụng tới: đây chỉ là chỗ đặt hình.

**Thân hình** (`character/rig.ts`). Các khối trụ thẳng được thay bằng khối tiện tròn có độ thon (`turned`): bắp đùi, bắp chân, cánh tay có chỗ phình chỗ thắt; áo bỏ trong quần với cạp quần riêng, tay áo có viền; giày có đế, mũi, gót; bàn tay có ngón cái; ba kiểu tóc dựng từ nhiều khối; vợt có cán, chụp cán, cổ vợt và khung tròn. Mặt là ảnh vẽ 512×256 cho từng trạng thái (`neutral`, `effort`, `joy`, `down`, `blink`): mắt có tròng, đốm sáng và mi, lông mày theo màu tóc, má hồng. Áo là ảnh vẽ 512×256 theo từng nhân vật (`pattern`: `slash`, `polo`, `yoke`, `vee`), có biểu trưng quả cầu trước ngực và số hoặc chữ sau lưng (`Look.back`); chữ được vẽ lại khi phông chữ tải xong. Các phần cứng nhiều màu (giày, tay, đầu tóc, vợt) được gộp mỗi phần thành một lưới màu ở đỉnh, nên dù chi tiết hơn nhiều, **số lệnh vẽ giảm** so với bản cũ.

**Chuyển động** (`character/pose.ts`), vẫn là toán thuần và vẫn theo luật "vợt đi trước":

- Đứng chờ cầu thì nhún nhẹ trên mũi chân (1,4 cm), vào và ra từ từ nên không giật khi chuyển sang chạy hay đánh. Ngực phập phồng, mắt chớp, mỗi nhân vật một nhịp riêng.
- Chạy: hông nhấp nhô theo sải chân, vai xoay ngược sải, tay không vợt đánh theo nhịp.
- Cú đánh trên đầu: lưng ưỡn ra sau trước khi vợt đi, rồi đổ người qua cú đánh. **Cú đập bật khỏi sàn** 20 cm, hai chân cắt kéo, lúc đáp gối chùng xuống 7 cm rồi duỗi lại; chỗ đáp có vòng bụi.
- **Vợt đi tiếp sau khi chạm cầu** (trước đây dừng tại chỗ rồi trôi về tư thế chờ): chéo qua người với cú trên đầu, vòng ra trước với cú ngang, hất lên với cú dưới thấp, rồi mới về. Nó rời điểm chạm chậm, nên đúng lúc chạm mặt vợt vẫn ở chỗ quả cầu; kiểm thử "vợt ở đúng quả cầu" vẫn giữ ngưỡng 5 cm.
- Thắng điểm: nắm tay giơ cao theo từng nhịp nhảy, hoặc nắm tay kéo về ngực. Thua điểm: tay chống hông, cúi mặt, lắc đầu.

**Hiệu ứng** (`render/fx.ts`), tất cả là lưới dựng sẵn và dùng lại, không tạo mảng mới mỗi khung:

- Vệt sau quả cầu: một dải 16 đoạn luôn quay mặt về máy quay, không có khi cầu bay chậm, dày và ấm màu dần khi cầu nhanh.
- Vệt cong sau đầu vợt khi vung nhanh (6 đoạn, mờ).
- Chớp sáng hình sao ở điểm chạm cầu: to và vàng với cú "Chuẩn!", nhỏ và xám với cú lệch; tắt sau 0,14–0,2 giây.
- Vòng bụi trên sàn khi cầu rơi, khi tiếp đất sau cú đập, khi lao người.
- Máy quay **không rung** theo cú đánh. Bản đầu của đợt này có rung vài centimét ở cú đập và cú phông mạnh; chủ dự án chơi thử ngày 2026-12-30 thấy nó giống khung hình bị giật nên đã bỏ hẳn.
- Hoa giấy rơi quanh người thắng trận (140 mảnh, một lệnh vẽ); **không có** khi giảm chuyển động.

**Chất liệu** (`render/look.ts`). Bảng sáng tối của kiểu vẽ hoạt hình giờ là dải 64 điểm ảnh chuyển mềm thay cho ba nấc cứng. Nhân vật có viền sáng ở mép (`rim`, chèn vào chương trình tô bóng của three bằng `onBeforeCompile`). Viền mực là bản sao lộn mặt được đẩy ra theo pháp tuyến, bề rộng tính theo khoảng cách tới máy quay nên nhìn gần hay xa nét vẫn đều; viền không ghi độ sâu và được vẽ trước phần thân, nên chỉ còn nét ở mép ngoài của cả người, không còn nét cắt ngang giữa tay áo và thân. Màu được ép về màn hình bằng `NeutralToneMapping`.

**Quầng sáng** (`render/post.ts`). Cảnh vẫn vẽ thẳng ra màn hình như trước (giữ khử răng cưa sẵn có). Sau đó chỉ những vật phát sáng (lớp `GLOW_LAYER`: bóng đèn, màn hình, chớp sáng ở điểm chạm cầu) được vẽ lại vào một ảnh nhỏ bằng một phần tư màn hình, làm nhòe hai lượt, rồi phủ lên cùng lúc với viền tối bốn góc bằng một lượt vẽ toàn màn hình. Trước các vật sáng, người chơi (lớp `SHADE_LAYER`) được vẽ màu đen vào cùng ảnh nhỏ đó, có bộ đệm chiều sâu, để quầng của biển LED không tràn qua người đứng trước nó. Hai nguồn sáng của mỗi sân nằm trên mọi lớp: lượt quầng sáng chỉ nhìn một lớp, và nếu nguồn sáng không nằm trong lớp đó thì three coi là ánh sáng đã đổi và dựng lại mọi chất liệu có ánh sáng ở khung sau. Lượt này bị bỏ hẳn khi không vật sáng nào nằm trong khung hình của máy quay và không có chớp nào trên màn hình. Cách làm đầu tiên (bộ `EffectComposer` với `UnrealBloomPass` của three, vẽ cả cảnh vào ảnh trung gian) đã bị bỏ vì quá chậm trên card tích hợp: bộ tự hạ chất lượng tắt nó ngay ở giây đầu. Mỗi sân có một bộ số riêng (`GRADES` trong `render/index.ts`).

`render/quality.ts` giờ có ba nấc: máy chậm thì bỏ quầng sáng trước, rồi giảm số điểm ảnh, rồi tắt bóng. Nấc nào làm khung hình nhanh lại thì được giữ hẳn: nếu sau đó lại chậm (đổi sang sân nặng hơn) thì game bỏ tiếp nấc sau, không bật lại nấc trước. Luật cũ vẫn giữ: bỏ mà khung hình không nhanh lên ít nhất 10% thì trả lại.

## Sân trường

Dựng hoàn toàn bằng mã trong `render/scene/`. Mọi vật đứng yên (dãy lớp, tường rào, ghế đá, xe đạp, thân cây, dãy nhà phố) được gộp thành **một** lưới, màu nằm ở đỉnh (`scene/kit.ts`), nên cả sân chỉ tốn một lệnh vẽ. Nền, mặt sân sơn, băng rôn và bảng tên là ảnh vẽ bằng canvas lúc mở game. Tán cây, lá cờ, cánh hoa và học sinh là lưới riêng vì chúng cử động.

Làm lại ở đợt nâng hình ảnh 2026-12-28:

- **Dãy lớp** (`school.ts`): thân nhà hai tầng, mái ngói hai dốc có đầu hồi, khối giữa nhô lên mang bảng tên trường và đồng hồ, cột có đế và đầu cột, lan can, cửa có ô thoáng, cửa sổ kính có chớp lá sách, bồn hoa gạch. Hai băng rôn, bảng tên và đồng hồ dùng chung một ảnh và một lưới.
- **Phố sau tường** (`houses.ts`): 24 căn nhà ống màu nhạt (ban công, mái hiên, bồn nước, cục nóng điều hòa), cột điện với dây võng. **Bầu trời** (`sky.ts`) là một vòm với ảnh vẽ 2048×1024: trời chiều, mây, hai lớp mái nhà mờ xa. Sương mù màu trời từ 26 m đến 135 m.
- **Cây phượng** (`tree.ts`, `buildGrove`): năm cây, thân cong quét vôi, cành vươn tới từng cụm lá, 18 cụm lá mỗi cây, hoa đỏ. Cả năm tán là **một** lệnh vẽ; lá đung đưa trong chương trình tô đỉnh nên không tốn gì ở phía JavaScript.
- **Cánh phượng rơi** (`petals.ts`): 54 cánh, một lệnh vẽ, chuyển động tính hết trong chương trình tô đỉnh; ẩn khi người dùng chọn giảm chuyển động.
- **Bóng nắng vẽ sẵn** (`shade.ts`, `light.ts`): bóng của mọi vật đứng yên (nhà, cột, lưới, lan can, tán cây có đốm nắng lọt qua lá) được vẽ thẳng vào ảnh nền và ảnh mặt sân lúc dựng sân, thay vì đi qua bản đồ bóng. Bản đồ bóng 1024 giờ chỉ còn vẽ hai người chơi và thân các em học sinh, nên rẻ hơn trước dù cảnh nhiều chi tiết hơn. Cái giá: bóng người chơi không đổ lên ghế hay tường, và chỗ bóng thật của một em học sinh chồng lên bóng vẽ sẵn của ghế thì tối hai lần.
- **Sân**: nền bê tông có đường lát, lối gạch đỏ dọc dãy lớp, cánh hoa rụng, hình phấn (lò cò, ô ăn quan); mặt sân hai sắc xanh có vết mòn; lưới dệt mịn hơn, có băng trắng.
- **Học sinh** (`crowd.ts`): đầu to tròn, tóc có mái, bím tóc và váy cho bé gái, mắt, má hồng, khăn quàng có nút thắt. Cách phản ứng và cấu trúc ba lưới mỗi em không đổi.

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

**Khán đài** (`render/scene/stands.ts`): bốn dãy quanh sân, 1.898 người (trước đợt 2026-12-28 là 1.990; ghế ở chỗ hai đường hầm cuối sân bị bỏ trống), kín 93% chỗ, cứ 14 ghế có một lối đi. Mỗi người là thân, đầu và hai tay, vẽ bằng `InstancedMesh`: ba lưới cho mỗi dãy, tức 12 lệnh vẽ cho cả nhà. Dãy nào không lọt vào khung hình thì không được vẽ: mỗi khung, hộp bao của từng dãy được thử với khung nhìn của máy quay (`Stands.update(time, still, camera)`). Trong trận, dãy sau lưng máy quay (544 người) luôn bị bỏ, còn 1.354 người; trên điện thoại cầm dọc thường không dãy nào được vẽ. Phép thử có sẵn của three (một khối cầu bao cả dãy) không dùng được, vì máy quay đứng lọt trong khối cầu của dãy sau lưng nó; lượt soát mã ngày 2026-12-25 đo ra điều này. Một nửa cổ vũ mỗi bên, chia ngẫu nhiên. Phản ứng lấy từ cùng một `Reaction` như sân trường:

- Điểm nhỏ (độ nóng dưới 0,4): nửa nhà của người thắng điểm vỗ tay tại chỗ.
- Từ 0,4: hai phần ba trong số họ đứng bật dậy giơ tay hoặc vẫy, phần còn lại vỗ tay; mỗi người trễ 0,05 đến 0,6 giây.
- Cú ăn điểm sau loạt đánh hay (từ 0,6) và điểm kết trận: nửa nhà bên kia cũng vỗ tay.
- Điểm kết trận: không ai chỉ vỗ tay, cả nửa nhà đứng dậy 5 giây.
- Giữa hai điểm khán đài đứng yên và không tốn gì: ma trận chỉ được ghi lại trong lúc có phản ứng (tối đa 7,5 giây sau một điểm).

Làm lại ở đợt nâng hình ảnh 2026-12-28 (giao diện `Stage` không đổi):

- **Khán giả** có thân thon có vai, đầu có tóc, hai tay; mỗi người 76 tam giác (trước là 90). Chương trình tô riêng, không tính ánh sáng từng điểm ảnh: màu theo hàng ghế, sáng ở mép. Đung đưa lúc ngồi, quay đầu theo quả cầu và chồm tới khi loạt đánh căng đều tính trong chương trình tô đỉnh; ma trận vẫn chỉ được ghi lại trong lúc có phản ứng.
- **Biển LED** (`led.ts`): mọi dải biển quanh sân gộp thành một lưới, chữ (tên game và BADMINTON HUB) chạy chậm, mỗi dải hiện bao nhiêu vòng chữ là tùy chiều dài của nó nên chữ không bị bóp méo và một dải có thể dừng giữa chừng một chữ, có vệt sáng quét và chớp vàng khi có điểm. Bốn màn hình góc và hai màn hình cuối sân là một lưới, hiện tỉ số của trận đang đánh; ảnh của chúng chỉ được vẽ lại khi tỉ số đổi. `shed()` cho một lưới độ sáng khác trong lượt quầng sáng, để quầng không làm trắng cả biển.
- **Nhà** (`hall.ts`): vỏ nhà, sàn có ảnh sáng tối vẽ sẵn, khung khán đài có lối đi và đèn bậc, lan can, hai đường hầm có máy quay truyền hình, giàn thép mái, tầng trên là một tấm ảnh vẽ. Phần dựng hình là một lưới gộp, không đổ bóng.
- **Đèn** (`beams.ts`): giàn treo, 20 chóa đèn, tám luồng sáng (một lưới cộng màu; tắt trên màn hình dọc). Vẫn chỉ có một nguồn sáng trời và một nguồn sáng chính: vùng sáng trên thảm, bóng đèn phản chiếu và ánh hắt trên sàn là ảnh vẽ hoặc tính trong chương trình tô của thảm (`matSurface` trong `arena.ts`).
- **Máy ảnh chớp** trên khán đài: 150 điểm, chỉ hiện ở điểm nóng và điểm kết trận.
- Trọng tài tròn trịa hơn, dùng chung một chất liệu có viền sáng. Bảng điểm cạnh sân không đổi.
- Người chọn giảm chuyển động: khán đài không đung đưa, biển không chạy chữ và không chớp, luồng sáng đứng yên, không có máy ảnh chớp.

Hai dãy cuối sân đặt lùi ra xa (từ 22,5 m) vì máy quay trên màn hình dọc lùi tới 20 m và cao tới 16 m; kiểm thử `tests/stands.test.ts` kiểm rằng với mọi tỉ lệ màn hình, máy quay không bao giờ nằm giữa khán giả.

### Sáu nhân vật

Đợt 2b thêm hai nhân vật nữ theo yêu cầu của chủ dự án (2026-12-30): **Út Mai** (áo vàng hoa mai viền xanh lá, váy trắng, tóc đuôi ngựa) và **Chị Sen** (áo hồng sen vai kem, váy xanh lá sen, tóc ngang cằm). Cả tên lẫn hình đều tự đặt, không mô phỏng ai. Hai người đấu với nhau (`FOE`). Sáu thẻ nhân vật xếp ba cột từ màn hình rộng 640 px trở lên, hai cột trên điện thoại cầm dọc; bảng chọn vì thế cao hơn màn hình ở hầu hết các cỡ, nên hàng nút "Vào trận" và "Quay lại" được ghim ở cuối màn hình, các lựa chọn cuộn bên dưới nó. Bộ dựng hình thêm hai kiểu tóc, một chiếc váy ngắn cùng màu với quần bên trong (đùi ló ra khi xoạc chân sẽ đọc thành quần), mi dài và lông mày mảnh.

Thêm hai tay vợt chuyên nghiệp, mang tên **Lý Tông Vỹ** và **Lâm Đan** theo quyết định của chủ dự án (2026-12-25). Chỉ có **tên** là của người thật: thân hình, khuôn mặt, màu áo đều tự vẽ như hai nhân vật đầu, không mô phỏng người thật và cố ý tránh màu áo đội tuyển nào. Tên người thật trên sản phẩm quảng bá cần được chính người đó cho phép; việc này **chưa làm**, chủ dự án đã được báo. Tên nằm ở `CHARACTERS` trong `ui/strings.ts`, đổi một chỗ là xong.

Các nhân vật chỉ khác nhau về hình (`render/character/looks.ts`), không khác chỉ số: mô phỏng không biết ai là ai. Hai nhân vật sân trường đấu với nhau, hai tay vợt chuyên nghiệp đấu với nhau (`FOE`); nhân vật nào cũng chơi được ở cả hai sân.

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

Đây là số đo sau khi bỏ vẽ các dãy ngoài khung hình (trước đó là 229 và 227 nghìn tam giác, vì dãy sau lưng máy quay vẫn bị vẽ). Ở lượt đo này máy đang chạy việc khác, nên dòng 1920×1080 có vài khung bị rớt (1 % chậm nhất là 33 ms); lượt đo trước, khi máy rảnh, là 16,8 ms với nhiều tam giác hơn. Nhà thi đấu nhiều gần gấp đôi số tam giác của sân trường trên màn hình ngang (1.399 khán giả, mỗi người chừng 90 tam giác) nhưng số lệnh vẽ như nhau. Tức là giữ được 60 khung hình mỗi giây, bị chặn bởi tần số màn hình. Số lệnh vẽ và tam giác tính cả lượt vẽ bóng. Phần lớn lệnh vẽ là hai nhân vật (mỗi khối hình một lưới, cộng viền). **Chưa đo trên điện thoại thật nào.** Nếu khung hình chậm kéo dài, game tự bỏ quầng sáng (từ đợt 2026-12-28), rồi giảm số điểm ảnh, rồi tắt bóng mặt trời (`render/quality.ts`). Nếu giảm mà khung hình không nhanh hơn ít nhất 10% thì đó là màn hình tự chậm (điện thoại bật tiết kiệm pin chỉ vẽ 30 khung hình mỗi giây): game trả lại mức cũ và thôi không thử nữa.

### Sau đợt nâng hình ảnh (2026-12-28)

Cùng máy, cùng card **Intel UHD Graphics 770**. Hai cách đo, vì chúng trả lời hai câu hỏi khác nhau.

**Có rớt khung hình không** (`npx playwright test perf --workers=1`, 30 giây theo nhịp màn hình 60 Hz):

| Khung | Sân | Trung bình | 1 % khung chậm nhất | Lệnh vẽ | Tam giác |
|---|---|---|---|---|---|
| 1920×1080, tỉ lệ 1 | sân trường | 16,9 ms | 16,8 ms | 232 | 131 nghìn |
| 1920×1080, tỉ lệ 1 | nhà thi đấu | 17,0 ms | 16,8 ms | 272 | 183 nghìn |
| 390×844, tỉ lệ 2 | sân trường | 16,8 ms | 16,8 ms | 192 | 103 nghìn |
| 390×844, tỉ lệ 2 | nhà thi đấu | 16,7 ms | 16,8 ms | 263 | 119 nghìn |

Tức là vẫn 60 khung hình mỗi giây ở cả bốn trường hợp, và bộ tự hạ chất lượng không phải can thiệp (`post` và `shadows` còn bật, tỉ lệ điểm ảnh giữ nguyên).

**Mỗi khung tốn bao nhiêu** (không bị màn hình chặn: mỗi khung hình chạy một bước rồi đọc lại một điểm ảnh để buộc card vẽ xong; trung bình 600–900 khung, hai lượt, máy rảnh):

| Khung | Sân | Bản trước | Bản này |
|---|---|---|---|
| 1920×1080, tỉ lệ 1 | sân trường | 6,4–6,6 ms | 7,1 ms |
| 1920×1080, tỉ lệ 1 | nhà thi đấu | 7,5–7,7 ms | 10,7–10,8 ms |
| 390×844, tỉ lệ 2 | sân trường | 5,0–5,2 ms | 5,3 ms |
| 390×844, tỉ lệ 2 | nhà thi đấu | 5,7–6,2 ms | 6,3 ms |

Phần mã chạy (mô phỏng và gửi lệnh vẽ) gần như không đổi: 1,3 → 1,1 ms ở sân trường, 1,7 → 2,0 ms ở nhà thi đấu; số lệnh vẽ giảm (337 → 232 và 330 → 272) dù số tam giác tăng. Phần tăng nằm ở card đồ họa. Nhà thi đấu trên màn hình lớn là chỗ đắt nhất: thêm khoảng 3 ms, trong đó 1,2 ms là của nhân vật, quầng sáng và chỉnh tông màu, 2,1 ms là của nhà thi đấu dựng lại. Đo bằng cách tắt từng thứ: quầng sáng 1,0 ms, bóng đổ 0,8 ms, chỉnh tông màu 0,5 ms, sương 0,3 ms; thay **mọi** bề mặt bằng màu trơn chỉ bớt được 1,4 ms, nên không có một chương trình tô nào đáng bị cắt riêng. Còn dư 36% thời gian của một khung 60 Hz trên card tích hợp này (trước là 54%). Máy yếu hơn thì `quality.ts` bỏ quầng sáng trước tiên.

Hai thứ đã cắt sau khi đo:

- Bộ `EffectComposer` của three bị thay bằng lượt quầng sáng nhỏ (xem "Đợt nâng hình ảnh").
- Ở sân trường, thứ duy nhất phát sáng là mặt trời, mà mặt trời ở sau lưng máy quay gần suốt trận. Lượt quầng sáng giờ bị bỏ khi không vật sáng nào nằm trong khung hình (`lit()` trong `post.ts`): 7,5 → 7,1 ms.

**Khung khựng.** Trong Chromium không cửa sổ của Playwright (card thật, ANGLE trên Direct3D 11), mỗi lần game ghi lại một vùng đệm đỉnh hoặc đẩy lại một ảnh lên card thì ba khung hình sau card đứng 50–130 ms. Bản trước cũng bị ở sân trường, mỗi lần giao cầu một lần (vệt sau quả cầu). Các vùng đệm được ghi lại mỗi khung (dải vệt trong `fx.ts`, lá cờ, hoa giấy) giờ được khai báo `DynamicDrawUsage`, và trong chế độ đó các lần khựng ở cú giao cầu hết hẳn; còn lại là lần đẩy ảnh bảng điểm sau mỗi điểm, rơi vào quãng nghỉ 1,6 giây. Trong **Edge thật** (cùng bài đo, 30 giây mỗi sân, ngưỡng 25 ms): sân trường 0 khung chậm (bản trước 1), nhà thi đấu 1 khung chậm, là lúc dựng sân. Lần dựng nhà thi đấu đó dài hơn trước (khoảng 0,5 giây so với 0,2 giây); nó xảy ra một lần, lúc sân lần đầu hiện ra trên màn hình chọn, không phải giữa trận.

**Chưa đo trên điện thoại thật nào**, và chưa đo ở màn hình 120 Hz hay 144 Hz: ở đó nhà thi đấu 1920×1080 trên card này (10,8 ms mỗi khung) không còn kịp 120 khung hình mỗi giây như bản trước (7,6 ms), dù hình vẫn đều nhờ vẽ giữa hai bước mô phỏng.

## Điều chỉnh cảm giác

Những con số nên thử trước khi sửa mã: `MOVE` (tốc độ, gia tốc), `WINDUP`, `REACH`, `GRADE_WINDOW`, `SPREAD`, `SHOTS` (độ sâu, góc, lực từng cú), `AI`.

## Hướng thiết kế giao diện

Giao diện game là một thế giới riêng, không dùng `DESIGN.md` của ứng dụng tìm kèo: bảng điểm lật tay và biển hiệu sơn tay. Ba màu: xanh mực `#14261f`, giấy kem `#f4ecd6`, vàng núm cầu `#f2c230`. Hai phông dùng chung với sản phẩm: Barlow Condensed (tiêu đề, số) và Be Vietnam Pro (chữ thường). Biển hiệu trong hai sân được vẽ một lần bằng Barlow Condensed, nên `main.ts` chờ phông này (tối đa 1,5 giây) rồi mới dựng sân; `fitLettering` (`render/look.ts`) thu nhỏ chữ khi tên dài hơn tấm biển. Vàng dành cho hành động chính và người đang giao cầu.

## Lưu trên máy người chơi

Hai khóa `localStorage`, đều là tùy chọn, không phải điểm số: `sannha.guideSeen` (đã xem hướng dẫn) và `sannha.muted` (tắt tiếng).

## Khác với bản thiết kế

Mục 5.5 của thiết kế tả đầu vợt là một khối cầu quét theo cung vung và chỉ tính chạm khi cung đó cắt đường cầu. Mã làm gọn hơn: tới thời điểm vợt đi qua, cầu nằm trong tầm với quanh "điểm đẹp" thì là chạm, và đường vung (`sim/swing.ts`) được dựng đi qua đúng điểm đó. Vì game vốn tự chọn cung vung đi qua quả cầu khi người chơi đứng trong tầm, hai cách cho cùng kết quả với người chơi; cách này ít chỗ sai hơn.

## Giới hạn đã biết ở Đợt 2c (2026-12-31)

- **Chưa có người nào chơi thử các sửa đổi của đợt này.** Mọi số đo là từ kiểm thử, máy đấu máy và "người bấm theo vòng sáng"; cảm giác của cú vẩy và của máy Dễ mới chưa ai xác nhận.
- Cú vẩy vẽ bằng đúng động tác vung thường, chỉ nhanh hơn (0,05 giây thay cho 0,10 đến 0,19); chưa ai xem nó có giật không. Máy cũng được hưởng cú vẩy, vì nó chơi qua cùng một cổng điều khiển.
- Loạt đánh dài hơn rõ (xem "Sau lần chơi thử mù thứ hai"): một trận tới 11 giữa hai máy Vừa mất khoảng 7 phút (không có số đo của bản trước để so). Nếu người chơi thấy trận kéo dài quá thì chỗ chỉnh là sai số của máy, không phải các luật mới.
- Mức Dễ vẫn thua "người bấm theo vòng sáng" 88–11: người giả lập đó có đôi chân của máy Vừa nên mạnh hơn người mới chơi. Chưa biết người thật thấy mức Dễ mới thế nào.
- Bộ kiểm thử đơn vị chạy lâu hơn (35 giây thay cho 12 giây trên máy này), vì các trận máy đấu máy trong kiểm thử dài hơn.
- Các giới hạn sau của Đợt 2b **còn nguyên**: đánh ngang với cầu sát sàn sát lưới vẫn vọt lên; bỏ nhỏ đổi kiểu ở mốc 2,2 m mà màn hình không báo; máy quá yếu thì trận chạy chậm; chưa thử trên điện thoại thật; bảng báo điểm che vạch cuối sân bên kia trên điện thoại cầm dọc.
- Đoạn phim trên trang chủ đã quay lại ngày 2026-12-31 (trận số 28): sân trường là Út Mai gặp Chị Sen, nhà thi đấu có một pha nhảy đập ở giây 11 đến 12. Tệp vẫn nặng 2,8 MB và vẫn báo sai độ dài lúc mới tải (3,3 giây, thật ra 16 giây), như bản trước.
- Windows trên máy làm việc đôi khi giữ riêng một dải cổng trùng với cổng 4173 của kiểm thử trình duyệt; khi đó chạy với `E2E_PORT=4320`.

## Giới hạn đã biết ở Đợt 2b (2026-12-30)

Các mục có chữ **(đã sửa ở Đợt 2c)** được giữ lại để biết lỗi từng ở đâu.

Phần lớn từ lần chơi thử mù thứ hai (`QA_REPORT.md`).

- Ba thay đổi làm sau lần chơi thử đó (bỏ nhỏ lệch nhịp, giới hạn quãng bay của cú đánh ngang tính sau độ lệch, hai nút của màn hình chọn luôn nằm cuối màn hình) chỉ được kiểm bằng kiểm thử, số đo và ảnh chụp; **chưa có người chơi thử lại.**
- Cú đánh ngang khi cầu thấp hơn 0,9 m và cách lưới chưa tới 0,25 m vẫn vọt lên 3 đến 6 m (xem "Nút nào ra cú đó").
- Bỏ nhỏ với cầu thấp: đứng cách lưới từ 2,2 m trở vào là bỏ nhỏ sát lưới (rơi cách lưới 0,6 đến 0,9 m), xa hơn là bỏ nhỏ thường (1,9 đến 2,3 m). Lệch 15 cm chỗ đứng đổi điểm rơi 1,4 m, và trên màn hình không có gì báo. Luật có từ Đợt 1.
- **(đã sửa ở Đợt 2c)** Cầu rơi dốc ngay trên đầu hoặc hơi sau lưng: bấm Ngang hoặc Đập lúc cầu còn cao 2,5 đến 2,8 m thì khi vợt tới nơi cầu đã xuống ngang hông và ở sau người, nhân vật vung ngang và hụt (gặp 2 lần trong 359 cú). Chưa tìm nguyên nhân; không rõ có từ trước hay không.
- **(đã sửa ở Đợt 2c)** Nhảy đập bấm thật sớm thì đón cầu ở 3,0 đến 3,3 m và luôn chỉ được "Tốt"; muốn "Chuẩn" phải bấm trễ hơn một chút để vợt gặp cầu gần điểm đẹp (2,75 m). Đúng với luật chấm điểm chung, nhưng ngược với cảm giác "đón càng sớm càng hay".
- **(đã sửa ở Đợt 2c)** Máy mức Dễ gần như không phải đối thủ (người chơi thử thắng 11–0, máy hụt 5 đến 16 cú mỗi trận). Mức Khó chưa làm.
- **(đã sửa ở Đợt 2c)** Hất cầu từ cuối sân lên cao 11 đến 12 m và bay gần 3 giây, làm loạt đánh chậm lại.
- **(đã sửa ở Đợt 2c)** Điện thoại cầm ngang: thẻ hướng dẫn lúc giao cầu đầu tiên che phần sân bên trái và thiếu dòng "giữ hướng để chọn điểm rơi".
- Máy quá yếu (dưới khoảng 15 khung hình mỗi giây) thì trận đấu chạy chậm lại chứ không bỏ bước; chưa thử trên điện thoại thật nào.
- Thể lực và chạy nhanh không được làm (người xây tự quyết, xem bản thiết kế mục 6.1).
- **(đã sửa ở Đợt 2c)** Đoạn phim trên trang chủ chưa quay lại, nên chưa có Út Mai và Chị Sen trong đó.

## Giới hạn đã biết ở đợt nâng hình ảnh (2026-12-28)

- Chủ dự án chưa xem bản này. Mức "7–8 điểm" là mục tiêu của đợt, chưa phải đánh giá của ai ngoài người làm.
- Chưa chạy trên điện thoại thật, Safari hay Firefox. Mọi số đo là từ Chromium và Edge trên một máy bàn có card Intel UHD 770.
- Mỗi khung hình đắt hơn trước, nhất là nhà thi đấu ở 1920×1080 (xem "Hiệu năng"). Trên màn hình 120 Hz với card tích hợp, sân đó không còn đủ 120 khung hình mỗi giây.
- Lần đầu nhà thi đấu hiện ra, hình đứng khoảng 0,5 giây (trước là 0,2 giây).
- Sân trường: bóng đổ thật chỉ còn của người chơi và học sinh. Bóng của trường, cây và ghế là ảnh vẽ sẵn trên nền sân, không đổi theo gì cả. Tán phượng nhìn gần còn đơn giản; nửa sân bên phải ít chi tiết hơn bên trái.
- Nhà thi đấu: đầu khán giả sáu cạnh, thấy rõ khi máy quay vào gần; luồng đèn mờ trong góc nhìn lúc đánh và tắt trên màn hình dọc; biển LED chớp khi có điểm làm chữ nhạt đi khoảng một giây; chữ số trên màn hình góc ló ra ở hai góc trên của khung hình; trọng tài không có nét viền mực như người chơi.
- Quầng sáng không tràn qua người chơi (lớp `SHADE_LAYER`), nhưng vẫn tràn qua lưới, cột lưới, ghế trọng tài và trọng tài khi họ đứng trước biển LED.
- Người chọn giảm chuyển động không thấy chớp sáng ở điểm chạm cầu, bụi dưới chân, vệt vợt, hoa giấy; nhân vật không nhún và không thở (`still` của `stepAnimator`). Vệt sau quả cầu được giữ vì mắt bám theo nó. Phần này mới được kiểm bằng kiểm thử đơn vị, đọc mã và ảnh tĩnh; chưa ai xem trên máy bật chế độ đó.
- Khi hai người chơi chồng lên nhau trên màn hình, nét viền mực của người đứng gần bị thân người đứng xa che mất ở chỗ chồng: mọi nét viền được vẽ trước, mọi thân được vẽ sau.
- Đồng hồ của tán cây và cánh hoa quay về 0 sau mỗi 3.600 giây, nên trang mở liền một giờ thì cây và hoa giật một khung hình.
- Các đoạn chương trình tô chèn vào chất liệu của three (`onBeforeCompile`) không tự kiểm rằng chỗ chèn còn tồn tại: nâng three lên bản đổi tên các đoạn đó thì hiệu ứng mất mà không báo lỗi.
- Các nhân vật vẫn chung một bộ động tác.
- Đoạn phim trên trang chủ đã quay lại từ bản này; nó nặng 2,8 MB như trước.

## Giới hạn đã biết ở Đợt 2a (nhà thi đấu)

- Cú lao người cứu cầu chưa có ai chơi thử; các con số (1,5 m, 0,6 giây) đặt theo số đo máy đấu máy. Nó áp dụng cho mọi quả cầu thấp, không riêng gần lưới, nên đỡ cú đập ở xa thân cũng dễ hơn trước. Không có tiếng riêng cho cú ngã, và khán đài không phản ứng riêng với một pha cứu cầu.

- Tên hai tay vợt chuyên nghiệp là tên người thật, dùng theo quyết định của chủ dự án; chưa xin phép ai. Xem "Sáu nhân vật".
- Âm thanh nhà thi đấu chưa ai nghe: nhạc có đủ "gay cấn" không, tiếng rì rầm có gây khó chịu không, chỗ nối vòng của nhạc và của tiếng rì rầm có nghe ra không. Hai bản dự phòng cho nhạc đã kiểm giấy phép CC0: Freesound 331878 (furbyguy, guitar synth, 48 giây) và 877282 (harrisonlace, trống dồn, 51 giây; dựng bằng một thư viện trống thương mại nên tôi không chọn).
- Chủ dự án đã chơi thử nhà thi đấu trên máy tính và trên một điện thoại ngày 2026-12-25 và nói ổn; không có số đo khung hình nào từ điện thoại đó. Nếu một máy chậm vì khán đài thì `render/quality.ts` không giúp được: nó chỉ giảm điểm ảnh và tắt bóng, còn khán đài là chi phí đỉnh hình. Khi đó: giảm `FULL`, số hàng trong `BANKS`, hoặc số cạnh của hình khán giả trong `stands.ts`.
- Trên điện thoại cầm dọc, máy quay nhìn chúc xuống nên gần như không thấy khán đài trong trận; chỉ nghe thấy. Cầm ngang thì thấy.
- Các nhân vật chỉ khác hình, không khác lối đánh. Hai tay vợt mới chưa có động tác riêng nào.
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
