# Changelog

All notable changes to DIL are documented here, ordered newest-first.

---

## [Unreleased] — 2027-01-02

### docs: cái giá của việc nhìn mãi vào điều chưa hiểu
**Commit:** `19de872`

Một thứ từng vắng mà chưa hiểu vì sao thì mỗi lần nó đến mind lại nhìn vào, model trả lời gì cũng vậy. Đo lại trên 1.040 đời: kết quả gần như không đổi, còn thời gian ở những thế giới có đồng hồ và tàu tăng tới khoảng rưỡi, không tăng dần theo tuổi. Ghi vào `STATUS.md`.

---

### feat: biết chờ, nghĩ ở chỗ dốc nhất, và giữ lại điều chưa hiểu
**Commit:** `9e54954`

Phần dựng cho luật ở mục dưới. Plone duyệt ngày 2027-01-02, sau khi thử trong dil-models.

- **Chờ.** Một thứ có đến không được hỏi theo những gì đã xảy ra khi chu kỳ mở, dù nó đến hay không. Một phán đoán rằng thứ ấy sẽ đến, đọc từ một thứ khác, còn đứng chừng nào dấu hiệu của nó còn đứng, và chỉ được trả lời một lần: khớp khi thứ ấy đến, không khớp khi dấu hiệu đã qua hoặc khi khả năng "không đến" vượt khả năng "đến muộn" (`awaiting`, `tooLate`). Không có thời hạn đặt sẵn. Log ghi `awaited` cùng dữ liệu nó dựa vào, và phép kiểm đòi đúng như vậy.
- **Nghĩ ở đâu** (`slope.ts`, `SLOPE_LAW`). Thay cho hàng đợi "chờ lâu nhất đi trước" (`waiting.ts`, đã bỏ) và mức một lượt nghĩ mỗi chu kỳ. Mind nghĩ tới khi không còn chỗ nào dốc.
- **Câu hỏi** (`questions.ts`, `QUESTION_LAW`). Điều đến ngược với điều đã biết và chưa hiểu được thì giữ lại trong `[data]`. Model có thể trả lời "vì sao" (`accounts`); câu trả lời là điều hình dung, không bao giờ là bằng chứng, và không quyết định mind nhìn vào đâu.
- **Đếm may rủi.** Một phán đoán lấy giá trị từ thứ khác nay được so với việc điều nó nói lúc đó vốn hay đến tới đâu, không phải trung bình mọi giá trị nó có thể nói (`evidence.ts`, `finding.ts`).
- **Geera-2 giữ nguyên.** Với thứ hiếm khi đến, như chuyến tàu mỗi ngày một lần, nó và model đứng sẵn đều không biết trước. Trước đây Geera-2 biết trước 180 trên 180 là nhờ cách hỏi làm lộ đáp án. Số đo ở `src/mind/models/README.md`.
- **`STATUS.md`:** hai con số cũ đo lại (đèn tắt hẳn: ba lần không khớp, trước ghi năm; năm mươi thứ im lặng: khoảng một phần tư giây mỗi chu kỳ, trước ghi 35 ms).
- **Kiểm:** 821 phép thử đạt. Ví dụ trong `GUIDE.md` chạy ra nhật ký như cũ.

---

### docs: luật nói khi nào còn chờ, nhìn vào đâu, và giữ gì làm câu hỏi
**Commit:** `740d7e8`

Plone đọc bản nháp và duyệt ngày 2027-01-02.

- **Protocol §3, §6.3 T7, §6.4, §13 tiêu chí 6:** câu "nó có đến không" được hỏi khi chu kỳ mở; điều còn đang chờ thì chưa phải là không khớp, và được ghi là như thế.
- **Protocol §6.6, §12 dòng J:** mind nhìn vào chỗ điều đã đến còn chưa giải thích được; không ai đặt sẵn điều gì là quan trọng, và câu trả lời của model không quyết định việc ấy. Điều chưa hiểu được giữ lại thành câu hỏi.
- **DIL-en-v11:** cùng những ý ấy.

---

## [Unreleased] — 2026-12-31

### docs: bỏ AGENTS.md, luật làm việc ở CLAUDE.md, mô tả ở CONTEXT.md
**Commit:** `a942bf6`

`AGENTS.md` phần lớn lặp lại `CONTEXT.md`. Plone duyệt gộp lại ngày 2026-12-31.

- **Vào `CONTEXT.md`:** những điều chỉ `AGENTS.md` có, phần lớn là lệnh cấm khi viết code, đặt vào đúng mục của chúng (§1, §3, §4, §5, §5a, §7a, §8).
- **Vào `CLAUDE.md`:** quy tắc viết code, build, test, commit, changelog, và dòng yêu cầu đọc protocol cùng `CONTEXT.md` trước khi sửa. Mục *Queued* đã trống nên bỏ.
- Chú thích trong 12 file code từng dẫn tới `AGENTS.md` nay dẫn tới chỗ mới. Không dòng lệnh nào đổi.
- **Kiểm:** 796 phép thử đạt, 96 liên kết đều tới nơi.

---

### docs: CLAUDE.md trỏ về luật chung của workspace
**Commit:** `17e8306`

Plone quyết ngày 2026-12-31: luật chung chỉ nằm ở `CLAUDE.md` của root, còn `CLAUDE.md` của mỗi repo trỏ về đó và chỉ giữ những gì riêng của repo. Bản chép hai mục *Other sessions in the same repository* và *Outbound disclosure* được bỏ khỏi file này. Trailer mẫu trong `AGENTS.md` không còn ghi tên một model cụ thể.

---

### docs: README là lời giới thiệu, phần còn lại có trang riêng
**Commit:** `610a686`

README dài 12.018 từ, nhiều thuật ngữ, và mục *Open items* ghi như nhật ký. Plone muốn README là một văn bản giới thiệu để người đọc nhanh chóng nắm được ý nghĩa của repo (2026-12-31).

- **`README.md`** viết lại, khoảng 1.100 từ: DIL là gì, ý chính, chạy ra sao, đã có gì và chưa có gì, chạy thử, điều cần biết trước khi chọn model.
- **`GUIDE.md`** (mới) nhận nguyên văn phần cách dùng và tra cứu. Mẫu nhật ký trong đó được in lại cho khớp bản hiện nay.
- **`STATUS.md`** (mới) nhận mục *Status* và *Open items*, viết lại theo chủ đề thay vì theo ngày: chưa dựng gì, giới hạn đã biết, phần để cho nơi triển khai, đã dựng gì.
- Những chỗ dẫn tới mục cũ của README trong tài liệu và chú thích code được trỏ sang trang mới. Số phép thử ghi trong README cũ (789) đã lỗi thời, nay là 796.
- **Kiểm:** ví dụ khởi đầu chạy đúng, 88 liên kết đều tới nơi, 796 phép thử đạt.

---

### feat: mỗi phán đoán được cân bằng cả những lần đã xa
**Commit:** `098b6fc`

Mind chỉ nhớ 64 lượt gần nhất của mỗi thứ, tính cả lượt im lặng. Một việc mỗi ngày một lần vì thế chỉ được cân bằng chưa tới ba ngày, và agent quên nó sau hai lần vắng gần nhau. Plone duyệt đưa vào ngày 2026-12-31.

- **Cách làm (`mind/learning.ts`):** mỗi phán đoán giữ chỗ của 16 lần gần nhất nó lên tiếng (`times`), không ghi đúng hay sai. Khi cân mà những gì còn nhớ chưa đủ, mind mở datum hoặc bản ghi im lặng ở chỗ ấy ra so lại. Chỗ nào store không xác nhận thì không được tính. Hai văn bản luật không đổi; `LEARNING_LAW` thêm một câu.
- **Bớt chép dữ liệu** khi cân và khi hỏi model, kết quả không đổi.
- **Model cũng phải xét bằng những lần ấy thì mới đủ tác dụng.** Geera-2 vẫn là bản mẫu kèm theo, và phần này chưa được đo với nó.
- **Giá phải trả:** một nếp đã thôi thì được bỏ chậm hơn khoảng một ngày.
- **README ghi thêm một giới hạn có từ khi mọi thứ được cân lại mỗi lần dùng:** agent biết càng nhiều thì mỗi chu kỳ càng chậm và log càng dài, khoảng bốn lần sau 50 ngày.
- **Kiểm:** 796 phép thử đạt.

---

### feat: mind cân lại mọi điều trước mỗi lần dùng, và suy luận được từ prior
**Commit:** `0787e11`, `8b558ab`

Plone quyết ngày 2026-12-28: bất kể một datum mang tag gì, nội dung gì, đến từ đâu, mind luôn phải đánh giá lại nó trước khi dùng cho một tình huống bất kỳ. Câu chữ của luật và phần code được duyệt ngày 2026-12-31.

- **Luật (protocol §6.6, §9, §12 tag J; DIL-en-v11 §6.4):** không gì được dùng khi chưa cân; con số ghi trong store chỉ là hồ sơ; phán đoán từng sai vẫn được cân như mọi điều khác; kết luận được dựa trên cả prior, miễn là nêu rõ.
- **Cân lại mỗi lần dùng (`mind/learning.ts`):** mỗi phán đoán được đếm lại từ những gì còn nhớ, và mọi phán đoán đều được đưa cho model, kể cả điều gần đây hay sai. Trước đây code bỏ chúng đi theo con số đã lưu.
- **Prior (`mind/priors.ts`):** điều host cho sẵn, ở dạng "khi … thì …", được dùng ngay lần đầu nó dính tới việc đang nghĩ. Nó chưa phải điều đã gặp, và không làm bằng chứng cho phán đoán nào. Cách khai báo: README, *Knowledge given beforehand*.
- **Cổng vào store** từ chối điều đến từ ngoài mà mang tag của mind. Trước đây một prior như vậy được tin như điều agent tự học.
- **Bộ kiểm tuân thủ:** tiêu chí 6 từng báo hụt khi một prior được đem ra dùng mà không qua truy vấn. Nay nó đọc tag từ bản ghi lúc vào store.
- **Geera-2 vẫn là model được kèm.** Nó kém đi ở thế giới có hai nguyên nhân (78 xuống 72 trên 100) và khá hơn khi thế giới đổi (26 lên 43, 32 lên 53). Số đo ở `src/mind/models/README.md`.
- **Chưa dựng:** cân điều trả về theo người nói ra nó. Luật đòi điều này; README ghi rõ là chưa có.
- **Tiêu chí 7 hụt thường hơn** khi chỉ còn một thứ không có quy luật, vì agent dám đoán cả thứ ấy.
- **Kiểm:** 794 phép thử đạt.

---

## [Unreleased] — 2026-12-28

### feat: dạng dữ liệu của suy nghĩ, và chỗ cắm trống cho cầu nối
**Commit:** `0e55612`, `a2ebefa`, `a2cf7f9`

Plone duyệt ngày 2026-12-28 cách chia: dil-core giữ dạng dữ liệu, cách học và chỗ cắm; cầu nối là của từng agent, vì dil-core là cơ chế vận hành dữ liệu chứ không phải một agent.

- **Dạng (`mind/scene.ts`):** một cảnh gồm các mảnh và chỗ của từng mảnh. Không nói mảnh nào đi với mảnh nào; mind tự học điều đó.
- **Cách học:** có hay không có một mảnh, liền trước, đứng trước, và "điều đến là mảnh liền sau". Chỉ thử và tính giá những điều gặp được ở ít nhất hai cảnh; thêm một đường tìm chọn điều kiện tách rõ nhất.
- **Chỗ cắm (`mind/bridges.ts`, `loadBridge`):** không kèm cầu nối nào. T3 và mind phải dùng cùng một cầu nối, nếu không vòng lặp không chạy. Không cắm thì mọi thứ như trước.
- **Cầu nối được cố định như model (protocol §9):** log ghi nó bằng digest của tệp; từ đó vòng lặp không khởi động với bản khác hay khi thiếu nó, bản sao lưu giữ tệp, và `dil conformance` đọc được. Kênh chưa từng có cầu nối thì được cắm một lần. Các bước thay một cầu nối hỏng chưa dựng.
- **Protocol §6.6** (`a2cf7f9`): cầu nối cho chữ chỉ cho biết có những chữ nào và đứng ở đâu; chữ nào đi với chữ nào là việc của suy nghĩ.
- **Ghi chú đề xuất** cho người viết cầu nối: README, *Bridges*.
- **Geera-2 chưa đọc được dạng này:** có cầu nối thì nó im lặng hoặc đoán sai. Tài liệu ghi rõ; model mặc định thì đọc được.
- **Geera-2 ở lại dil-core**, các bản sau không chép vào đây nữa (Plone, 2026-12-28).
- **Kiểm:** 789 phép thử đạt.

---

### feat: tìm quy luật nhanh hơn khoảng mười lần
**Commit:** `403cc55`, `e84aac5`

Khi mind nhớ theo từng thứ (mục dưới), 95% thời gian của agent nằm ở chỗ mind tìm quy luật (`mind/finding.ts`). Plone duyệt ngày 2026-12-28 việc làm cho nó nhanh hơn; mức đạt viết trước khi dựng, ở dil-models `remembering/DESIGN.md` §9.7.

- **`403cc55`, cùng kết quả:** xác suất đúng nhờ may được tính một lần, một điều trả về được tìm thẳng tới chỗ, giá trị được so bằng số. Trên 527.028 lần tìm, không lần nào khác.
- **`e84aac5`, không thử điều kiện không thể đáng giá:** mức chứng cứ cao nhất mà một điều kiện có thể để lại được tính trước (`mostFor`), kể cả các lần sai; điều kiện nào đắt hơn mức ấy thì bỏ qua. 61 lần trong 527.028 lần tìm cho kết quả khác. `FINDING_LAW` nói thêm điều này.
- **Đo:** 4 ngày, mỗi giờ thêm 4 thứ khác, từ 30–32 giây còn 2–3 giây. Điểm của 47 thế giới khác nhau nhiều nhất 0,04; tám phép thử đạt cả tám; 772 phép kiểm đạt.

---

### feat: điều mind học từ đó là điều dính tới thứ đang nghĩ
**Commit:** `0384f27`, `e1d165c`

Đây là bước 2 của thiết kế trí nhớ theo tag. Trước đây mind học từ 64 điều đến gần nhất, tính chung mọi thứ, nên càng nhiều thứ đứng yên trong phòng thì nó càng biết ít về cái đèn. Plone giữ bước này lại ngày 2026-12-24 vì một thế giới kém đi 7 đến 8 điểm, và duyệt nhập ngày 2026-12-28.

- **`0384f27`:** với mỗi thứ, mind nhìn 64 lần gần nhất của chính nó cùng những gì đứng quanh mỗi lần. DIL-en-v11, protocol §6.6 và §12 tag J nói thêm điều này.
- **`e1d165c`:** một điều kiện nói "khác giá trị này" trả giá theo số giá trị nó được chọn ra. Không có luật này, trí nhớ dài hơn làm mind nhận nhiều quy luật giả.
- **Còn kém:** Geera-2 yếu hơn ở thế giới có hai nguyên nhân mà nguyên nhân hiếm gặp trước. README của Geera-2 ghi rõ điều này. Geera-3 sửa điều đó, và ở ARLAVE.

---

### feat: toàn bộ store/ là bộ nhớ, và tìm được bằng nhiều tag cùng theo thời gian
**Commit:** `9d5e7a8`

Plone nói lại ngày 2026-12-23 điều v0.3.8 đã ghi sai: toàn bộ `store/` là bộ nhớ của agent, không phải riêng `[data]`. Đây là bước 1 của thiết kế trí nhớ theo tag; bước 2 (mind dùng trí nhớ ấy để học) chưa có ở đây.

- **`[event]` là lịch sử**, ghi mọi sự kiện dính tới agent. Mọi đối tượng chỉ được đọc; vòng lặp chỉ ghi thêm.
- **`[data]` là tri thức**, nội dung có thể thay đổi. Hai datum gần giống nhau được cùng nằm trong kho, vì một nhận định có thể đúng ở nơi này, lúc này mà sai ở nơi khác, lúc khác. Không được gộp chúng hay ghi đè cái này lên cái kia chỉ vì giống nhau.
- **Tag là để tìm lại**, không phải định nghĩa cứng. Số tag không có trần. Host gắn tag cho điều đến từ giác quan, mind gắn cho điều của mind. Tag trong `[data]` được thêm và sửa, mỗi lần đổi đều có dòng trong log.
- **Tìm bằng nhiều tag cùng lúc và theo chu kỳ** (`StoreView.find`): tìm từ log trước, rồi đối chiếu với `[data]`. Việc này dùng một chỉ mục dựng hoàn toàn từ log (`src/store/tag-index.ts`). Chỉ mục mất, hỏng hoặc thuộc log khác thì được dựng lại. Không tag nào nằm trong đó ở dạng đọc được.
- **Host gắn sẵn hai tag cho mỗi điều trả về:** `about` (của thứ gì) và `says` (nói gì, nếu không dài quá 64 ký tự).
- **Log ghi cả điều đã tìm**, dù có tìm thấy hay không.
- **Luật:** protocol §3, §9; DIL-en-v11.

**Đo trên kho có mã hóa** (20.250 datum, log 278.941 dòng, lấy nhiều nhất 64 datum):

| Tìm theo | Xem hết `[data]` | Qua chỉ mục |
| --- | --- | --- |
| Một tag phổ biến | 2.399 ms | 1,7 ms (chậm nhất 6,5) |
| Hai tag | 2.384 ms | 2,1 ms |
| Hai tag, hiếm và cũ | 2.385 ms | 0,7 ms |
| Ba chu kỳ, không nêu tag | 2.331 ms | 0,7 ms |

- Kết quả qua chỉ mục giống hệt khi xem hết `[data]`, kể cả khi tag bị thêm, sửa, gỡ hoặc kho được phục hồi về trước. Chỉ mục dựng lại giống chỉ mục đang dùng.
- Cái giá: chỉ mục chiếm 7,3 MB ở cỡ kho trên. 767 test, 767 đạt.

### feat: mind học việc một thứ có đến từ chính những lần nó đến
**Commit:** `d648c4e`

Lấp chỗ hở nêu ở mục ngay dưới. Trước đây mind chỉ học việc một thứ có đến hay không sau khi thứ đó đã im một lần. Trước lúc đó, nó chỉ kỳ vọng thứ ấy đến khi đoán được thứ ấy sẽ nói gì. Vì vậy xúc xắc luôn có mặt mà im lần đầu thì thường không thành mismatch. Plone duyệt thiết kế ngày 2026-12-23.

- **Đến hai lần là đủ để kỳ vọng lần thứ ba**, theo đúng luật tìm phán đoán đang có. Mind kỳ vọng "nó đến" mà không cần đoán được nó sẽ nói gì.
- **Hỏi như nhau dù thứ đó có đến hay không**, để model không đoán được từ câu hỏi rằng nó đang vắng.
- **Để riêng.** Trước lần im đầu tiên, "nó đến" chỉ được xét khi hỏi về chính việc nó có đến không. Để lẫn vào chỗ khác, nó làm sai suy luận nhiều bước của một model trong bộ test.
- **Ghi gộp.** Những lần đến được cộng vào phán đoán một lần, khi thứ đó im lần đầu, và bản ghi nêu đủ các lần ấy làm căn cứ. Ghi ở từng lần đến làm log nặng thêm khoảng 25–80%; ghi gộp thì không quá 4%.
- **Không học việc này cho những gì người giữ kho hay thân gửi tới**, vì chúng không đến thì không phải là im lặng.
- **Luật:** protocol §6.4, §6.6; DIL-en-v11 §6; `COMING_LAW` và `REASONING_LAW`.

**Đo trước và sau** (cùng model Geera-2):

| | Trước | Sau |
| --- | --- | --- |
| Xúc xắc có mặt 60 chu kỳ, lần im đầu là mismatch | 7/20 lượt | 20/20 |
| Đèn sáng 60 chu kỳ rồi mất hẳn: số mismatch | 1 | 5 |
| Thời gian một chu kỳ với 30 thứ luôn có mặt | 10 ms | 17 ms |

- Đèn mất hẳn gây nhiều mismatch hơn là đúng ý: đã thấy đèn 60 lần thì một lần im chưa đủ để bỏ điều đã học. Từ chu kỳ thứ sáu, im lặng là điều được kỳ vọng.
- Mỗi chu kỳ mind chỉ có một lượt nghĩ cho việc này. Nhiều thứ cùng xuất hiện một lúc thì thứ cuối được học muộn hơn bấy nhiêu chu kỳ.
- 47 thế giới thử trong dil-models cho kết quả giống từng byte, sau khi nới một dòng kiểm tra trong bản sao của bộ thử (dòng đó chưa biết câu hỏi mới). 764 test, 764 đạt.

### feat: im lặng chỉ là mismatch khi điều được kỳ vọng là một phản hồi
**Commit:** `c593675`

Plone đính chính ngày 2026-12-23: mismatch là phản hồi không khớp với kỳ vọng, nên im lặng hay vắng mặt không được khóa cứng vào khái niệm đó. Luật và code cũ còn khóa ở hai chỗ. Protocol §4 gọi một lần im lặng giữa những lần trả về là mismatch, dù kỳ vọng là gì. T7 thì tự đòi lại điều được kỳ vọng lần trước, kể cả khi mind không kết luận gì.

- **Ba trường hợp.** Kỳ vọng một phản hồi: im lặng là mismatch. Kỳ vọng im lặng: im lặng thì khớp, có phản hồi mới là mismatch. Không kỳ vọng gì: không khớp cũng không lệch. Lần đầu gặp một thứ chưa từng biết vẫn là mismatch như luật cũ.
- **T7 không kỳ vọng thay mind nữa.** Sau khi mọi thứ của chu kỳ đã đến, mind nói nó kỳ vọng gì ở từng thứ không đến (`ofMissing`, thay cho `notComing`). Quy tắc nào không trả lời câu này thì kỳ vọng gần nhất của nó vẫn đứng như trước.
- **Vẫn ghi, vẫn học.** Im lặng mà không ai kỳ vọng gì để lại một dòng nói đúng như thế, kèm những phán đoán đã lên tiếng mà mind không kết luận theo (`unconcluded`). Nhờ vậy một agent né mismatch bằng cách không kết luận gì sẽ lộ ra trong log. Bộ kiểm đối chiếu dòng đó với phần còn lại của chu kỳ.
- **Kỳ vọng tối thiểu của hành động** ("có gì đó trả về") được coi là khớp khi mind đã đoán im lặng cho mọi thứ có thể đến trong chu kỳ đó.
- **Sửa kèm:** thứ do kho của chính agent gửi lại từng bị đòi như thể môi trường còn nợ; nay không đòi nữa.
- **Luật:** protocol §3 thêm định nghĩa *Mismatch*; sửa §4 (E2), §6.3 (T7), §6.4, §6.5, §6.6 và tiêu chí 6 của §13. DIL-en-v11 sửa theo. Đề mục "An expectation waits, and silence collides" đổi thành "An expectation waits, and silence is an answer too".

**Đo trước và sau** (cùng model Geera-2):

| Tình huống | Vắng mặt bị ghi là mismatch, trước | Sau |
| --- | --- | --- |
| Mind không kết luận gì, đèn im 10 chu kỳ | 10 | 0 |
| Một thứ chỉ gặp một lần rồi thôi | 4 | 0 |
| Đèn tắt hẳn, 169 chu kỳ im, thứ khác vẫn đến | 4 | 1 |
| Mọi thứ cùng im, 60 chu kỳ | 60 | 4 |
| Một thứ đến ngẫu nhiên nửa số lần, 1.600 chu kỳ | 667 | 225 |

- Dòng thứ tư đính chính mục ngay dưới: số "169 còn 4" ở đó chỉ đúng khi vẫn còn thứ khác đến. Khi tất cả cùng im, sẹo chuyển sang kỳ vọng tối thiểu của hành động.
- 47 thế giới thử trong dil-models cho kết quả giống từng byte. Thời gian mỗi chu kỳ không đổi. 757 test, 757 đạt.
- **Chỗ còn hở** (đã lấp ở mục ngay trên)**:** mind chỉ học việc một thứ có đến hay không sau khi thứ đó đã im một lần. Trước lúc đó, nó kỳ vọng thứ ấy đến khi kết luận được thứ ấy sẽ nói gì. Vì vậy một con xúc xắc có mặt suốt 60 chu kỳ, khi im lần đầu, không thành mismatch trong 13 trên 20 lượt chạy. Đèn luôn sáng thì cả 20 lượt đều thành mismatch.

### feat: sự im lặng mà mind đã đoán trước không còn là mismatch
**Commit:** `5536e4f`

Bản trước để lại một chỗ hở: mind đã học được là đèn không đến nữa, nhưng vòng lặp vẫn chờ đèn và ghi sẹo ở mỗi chu kỳ. Luật vốn đã nói khác (protocol §6.4: im lặng được đoán trước thì khớp, trở lại mới là mismatch). Plone duyệt sửa ngày 2026-12-23.

- **Mind kết luận cả việc một thứ có đến hay không**, bằng model như mọi kết luận khác. Kết luận là không đến thì im lặng là điều được chờ. Nó im thì khớp; nó đến thì đó là mismatch, và phán đoán đã nói sai cũng nhận sẹo.
- **Hỏi đúng chỗ.** Thứ nào trả về thì hỏi lúc nó về, trước khi xem nó nói gì. Thứ nào không về thì hỏi sau khi mọi thứ của chu kỳ đã đến, vì sự im lặng đứng ở chỗ đó trong những gì đã xảy ra. Câu hỏi như nhau trong cả hai trường hợp, nên model không biết thứ đó đã về hay chưa.
- **Vẫn ghi, vẫn học.** Sự im lặng đã đoán trước để lại một dòng `expectation` có `silence`, kèm dữ liệu làm căn cứ. Mind nghe nó ở chu kỳ sau như mọi sự im lặng, nên điều học được không đổi.
- **Bộ kiểm** ([src/conformance/foreseen-silences.ts](src/conformance/foreseen-silences.ts)). Một agent có thể che chỗ sai bằng cách nói "tôi đã đoán là nó im". Vì vậy mỗi dòng như thế được đối chiếu với những gì trả về và những gì vắng mặt trong cùng chu kỳ.
- **Sửa kèm.** Khi một thứ trở lại ngược với dự đoán im lặng rồi lại vắng, vòng lặp từng chờ lại chính "sự im lặng"; nay nó chờ điều đã đến. Kỳ vọng im lặng do hành động đặt ra (`expect` với `none`) nay cũng để lại dòng ghi khi khớp, đúng như §6.4 đòi.
- **Luật:** protocol §6.4 thêm mục "Silence that is foreseen", §6.6 và tiêu chí 6 của §13 sửa theo; DIL-en-v11 §6 thêm phần giải thích.

Số đo, trước và sau:

| | Trước | Sau |
|---|---|---|
| Đèn tắt hẳn, im 169 chu kỳ: số lần ghi mismatch | 169 | 4 |
| Thứ đến ngẫu nhiên 1 lần trong 10, 1.600 chu kỳ: vắng mà không đoán được | 1.369 | 41 |
| Cũng thứ ấy: đến khi mind đoán là im (kể cả lần gặp đầu) | 9 | 152 |
| 50 thứ cùng im: thời gian một chu kỳ | 19 ms | 35 ms |
| 50 thứ cùng im: số dòng log sau 200 chu kỳ | 115.612 | 107.037 |

Còn lại:

- Log hầu như không ngắn đi: phần lớn là các dòng mind ghi khi đối chiếu từng phán đoán, không phải vết sẹo.
- Thứ đến hoàn toàn ngẫu nhiên một nửa số lần thì mind vẫn đoán, và chỉ đúng khoảng một nửa.

747/747 phép thử qua, trong đó 14 phép mới. Cả 47 thế giới thử của dil-models (26 chỉ xem, 21 có hành động) không có gì im lặng, và cho kết quả giống hệt từng dòng giữa bản trước khi mind học từ sự im lặng (`76c104c`) và bản này. Câu tương tự ở mục dưới khi viết ra mới dựa trên chín thế giới.

### feat: mind học từ điều không đến
**Commit:** `20e578b`

Plone hỏi vì sao model không phân biệt được cái đèn còn bật lại được với cái đèn tắt hẳn, dù đã thử nhiều lần. Lỗi nằm ở dil-core: đèn tắt hẳn không trả về gì, vòng lặp ghi sẹo cho sự im lặng đó ở mỗi chu kỳ, nhưng mind chỉ học từ điều trả về. Sau 170 chu kỳ im lặng, nó vẫn suy ra bấm nút thì đèn sáng. Plone duyệt sửa ngày 2026-12-23.

- **Sự im lặng là một điều đã xảy ra** ([src/mind/coming.ts](src/mind/coming.ts), `COMING_LAW`). Nó đứng đúng chỗ trong những gì mind nhớ, dưới tên `coming:<thứ đó>`. Mind học một thứ *có đến không* tách khỏi việc *khi đến nó nói gì*.
- **Vì sao phải tách.** Nếu coi im lặng như một giá trị của thứ đó, nó chen vào giữa các lần trả về và phá quy luật đã học: với một thứ chỉ đến trong nửa số chu kỳ, số lần đoán trúng rơi từ 320/320 xuống 79/320. Tách ra thì vẫn đủ 320.
- **Không có luật riêng cho sự "mất".** Bật lại được hay không là điều mind rút ra từ những lần đã thử.
- **Không phụ thuộc model.** Mind luôn nghe sự im lặng, kể cả khi model không nghe, và học như nhau với mọi model. Geera-2 không phải sửa gì.
- **Log.** Dấu niêm phong mỗi chu kỳ ghi thêm `silent`: thứ gì đã im, và vết sẹo nào ghi điều đó. Mind khởi động lại dựng lại được trí nhớ và lượt nghĩ từ đây.
- **Luật:** protocol §6.6 thêm mục "What did not come is among what it met"; DIL-en-v11 thêm phần giải thích.

Còn lại:

- Mind biết đèn sẽ im, nhưng vòng lặp vẫn chờ đèn và ghi sẹo ở mỗi chu kỳ.
- Nguyên nhân của sự mất chỉ học được khi nó lặp lại đủ nhiều trong những gì mind còn giữ. Mất một lần thì mind biết là đã mất, không biết vì sao.
- Host không khai thứ nào đang có mặt thì mọi thứ từng gặp đều bị chờ ở mỗi chu kỳ. Với 50 thứ như vậy, log dài gấp bốn lần trước.

733/733 phép thử qua, trong đó 10 phép mới. Ở những thế giới thử của dil-models mà không có gì im lặng, kết quả giống hệt trước.

### feat: Geera-2 thay Geera-1
**Commit:** `fec11eb`

Geera-1 có một lỗi suy luận, lộ ra khi thử cho agent hành động. Plone duyệt đưa Geera-2 vào và bỏ Geera-1 ra ngày 2026-12-23.

- **Lỗi của Geera-1:** nó so tổng số lần đúng. "Đèn tối" đúng 15/16 lần nên thắng "vừa bấm thì đèn sáng" đúng 6/6 lần, dù lần nào bấm thì câu đầu cũng sai.
- **Luật mới, ngoại lệ thắng quy tắc:** khi một phỏng đoán có mọi điều kiện của phỏng đoán kia và thêm điều kiện nữa, hai cái chỉ được so ở những lần chúng nói khác nhau. Ngoại lệ đúng hơn rõ ở những lần đó thì quy tắc không được nghe. Ngoài ra Geera-2 giống Geera-1.
- **Đo được** ([src/mind/models/README.md](src/mind/models/README.md)): khi agent chỉ quan sát, hai bản gần như ngang nhau. Khi agent hành động, ở thế giới bốn nút bốn màu, Geera-2 trả lời đúng 100%, Geera-1 đúng 84%. Các số này đo ở nơi dựng Geera, không nằm trong repo này.
- **Chỉ giữ bản mới nhất** (AGENTS.md): khi có bản mới thì bản trước được lấy ra, để dil-core không phình. Geera-1 còn trong lịch sử của repo.
- **Cách nạp đổi theo:** `dil-core/models/geera-2.js` thay cho `dil-core/models/geera-1.js`. Ai đang nạp Geera-1 theo tên gói cần giữ file đó cho riêng mình. Bản phát hành 0.3.0 chưa kèm Geera nên không bị ảnh hưởng.
- **Không đổi:** model đứng sẵn, luật thay model (§9), và dạng của một phỏng đoán. Số bài kiểm vẫn là 723.

### docs: Mode-B là những gì nằm ngoài agent và có thể lệch với kỳ vọng
**Commit:** `6ed1507`

DIL chưa nhất quán về Mode-B: §2.1 chia theo nguồn, trong hay ngoài agent; §2 và luật chỉ nói đến một other-entity, tức một bên có chủ thể; còn §3 đặt ranh giới hai mode ở chỗ có hay không một Other biết phản ứng. Plone định nghĩa lại ngày 2026-12-23.

- **Định nghĩa** (DIL-en-v11 §2, §8.4; protocol §3, §8.4): một nguồn thuộc Mode-B khi nó nằm ngoài agent và có thể trả về điều lệch với kỳ vọng của agent. Nó không cần có chủ thể, không cần cố ý, cũng không cần phản ứng với agent. Hòn đá hay cái đèn đều là nguồn như vậy.
- **Hai bậc kháng cự không phải hai mode** (DIL-en-v11 §3): kháng cự không có chủ thể gặp được ở cả hai mode; Other biết phản ứng chỉ gặp ở Mode-B.
- **T6–T8 không đổi yêu cầu, chỉ được nói rõ hơn** (DIL-en-v11 §7, §8.1; protocol §6.3, §8.1): chúng cần một Other biết phản ứng. Trước đây văn bản nói gọn là cần Mode-B, và với định nghĩa mới thì nói vậy không còn đủ.
- **Nguồn thuộc Mode-B chưa chắc đã hãm được sự suy thoái:** điều đó do §8.3 xếp hạng. Nguồn không bao giờ đổi thì rồi sẽ bị học thuộc.
- **Code:** chỉ sửa chú thích. Chú thích của [src/loop/recollection.ts](src/loop/recollection.ts) từng gọi việc nhớ lại scar trong log là một kênh Mode-B; đó là Mode-A, vì đến từ bên trong agent.
- **Còn lại:** T6 trong code ([src/loop/layers/t6.ts](src/loop/layers/t6.ts)) không biết nguồn nào biết phản ứng, nên vẫn tính kháng cự của vật vô tri vào `independence_evidence`, trái với DIL-en-v11 §2.1. Chỗ này có từ trước.

### fix: kháng cự từ thân của agent thuộc về Mode-A
**Commit:** `b43856a`

Bản ghi bên dưới chỉ nói thân không phải nguồn kháng cự bên ngoài, mà chưa nói nó là gì. Plone chỉ ra ngày 2026-12-23: bản chất nó vẫn là một nguồn kháng cự, và quy được vào Mode-A.

- **Mở định nghĩa Mode-A** (DIL-en-v11 §2, §6.1, §8.2, §8.5; protocol §3, §6.4, §8.2, §11, §13 tiêu chí 5): trước đây Mode-A chỉ gồm kháng cự từ dữ liệu agent đang giữ. Nay là kháng cự đến từ bên trong agent: dữ liệu đang giữ, và thân của chính nó.
- **Thân khác dữ liệu ở một điểm:** kháng cự của thân không do lăng kính của agent tạo ra, và agent không viết lại được. Nhưng nó chỉ cho biết tay có làm đúng lệnh không, nên chỉ sửa được điều agent nghĩ mình đã làm, không sửa được điều agent tin về region. Vì vậy có thân thì Mode-A phong phú hơn, chứ không thay được Mode-B.
- **Khi không phân biệt được** tay tự hỏng hay bị bên ngoài đẩy thì tính vào Mode-A, để agent không nhận nhầm thứ có thể là của mình thành kháng cự từ bên ngoài.
- **Hai phép đọc đã tính nhầm, nay đã sửa:** tiêu chí 5 từng lấy scar của thân làm bằng chứng rằng Mode-B có trả về và được ghi nhận; tín hiệu absorption ([src/runtime/absorption.ts](src/runtime/absorption.ts)) từng im lặng chừng nào tay còn trượt, dù mọi nguồn bên ngoài đã bị học thuộc.
- **Checker** nay nêu ở tiêu chí 5 có bao nhiêu scar là của thân.
- **Test:** thêm 1, tổng cộng 723.

### fix: bài kiểm khóa của store không còn thỉnh thoảng hỏng
**Commit:** `fb70137`

- **Vì sao hỏng:** bài kiểm tìm chữ "sun" trong chuỗi base64 của một dòng đã niêm phong. Base64 ngẫu nhiên có lúc trùng đúng ba chữ đó: đo được 219 trên 50.000 lần.
- **Bài kiểm còn không bắt được gì:** một dòng chưa hề niêm phong cũng qua được phép so này, vì base64 của nó cũng không chứa "sun".
- **Cách sửa** ([src/store/cipher.test.ts](src/store/cipher.test.ts)): tìm chính nội dung gốc trong các byte. Đo lại 50.000 lần, không lần nào hỏng. Phần mã hóa không đổi.

### feat: thân trả lời mọi lệnh, và tay không nghe lệnh là một mismatch
**Commit:** `8a857e6`

Bản ghi bên dưới nêu hai chỗ còn hở: log không phân biệt được host quên báo với tay không làm, và mind không cảm nhận được rằng tay mình không nghe lệnh. Plone giao đóng cả hai ngày 2026-12-23.

- **Host phải trả lời mọi lệnh** (protocol §4): bằng việc đã làm, hoặc bằng `{ by, do: null }` khi không làm gì. Tay chậm hơn vòng lặp thì khai trả lời trong bao lâu (`within`, tính theo chu kỳ hoặc mili giây); không khai thì là một chu kỳ.
- **Sửa luật §6.4:** trước đây luật chỉ cho giữ một kỳ vọng tối thiểu cho mỗi hành động, là sẽ có gì đó trả về, và cấm dựng thêm. Nay lệnh cho một tay đã khai còn kèm một kỳ vọng nữa: tay làm đúng việc đó. Kỳ vọng này không chứa gì ngoài chính lệnh mind đã phát.
- **Ba cách tay không nghe lệnh, log ghi khác nhau:** làm việc khác hoặc báo không làm gì là value-mismatch, có giá trị kèm theo; không trả lời là absence. Nguồn của cả ba là thân (`body:<tay>`). Làm đúng thì kỳ vọng được đáp trong im lặng.
- **Chưa biết thì học là chưa biết:** khi lệnh còn chờ trả lời hoặc không bao giờ được trả lời, khi T2 chưa vạch xong ranh giới, hoặc khi giác quan đang dừng, mind giữ chỗ của chu kỳ đó là `{ known: false }`, không học là đã làm, cũng không học là không làm.
- **Thân không phải nguồn kháng cự bên ngoài:** scar do tay gây ra không được tính khi xét nguồn kháng cự có đa dạng không (tiêu chí 5 và 7, tín hiệu mất đa dạng), và T6 không coi tay của agent là một Other.
- **Đo được:** vẫn phép thử cái đèn, 600 lần trả về, tay trượt một phần ba số lần. Host báo "không làm gì" thì mind đoán đúng 591; host im lặng ở những lần trượt thì đúng 590; tay không trượt thì đúng 591. 300 lần cuối đúng cả trong mọi trường hợp, như nhau với model đứng sẵn và Geera-1.
- **Checker** ([src/conformance/own-acts.ts](src/conformance/own-acts.ts)): mỗi lệnh cho một tay đã khai phải có kỳ vọng của nó và, khi đã hết hạn chờ, phải có câu trả lời hoặc bản ghi absence. Checker cũng nêu bao nhiêu lệnh không được trả lời.
- **Còn lại:** báo cáo có đúng sự thật không thì chỉ host biết. Lệnh cho một tay host không khai thì không bị chặn và không có kỳ vọng này.
- **Test:** thêm 2, tổng cộng 722.

### feat: thân báo lại việc tay đã làm, và mind học từ đó chứ không từ lệnh đã phát
**Commit:** `8c1aaf4`

Trước đây lệnh nào đã tới host thì mind coi là việc đã làm. Tay trượt, hoặc không hề nhúc nhích, thì mind vẫn học như thể mình đã làm. Plone duyệt ngày 2026-12-23.

- **Host báo lại** (protocol §4, `HostCycleInput.acts`): cùng đầu vào của chu kỳ kế, host phải báo mọi việc các tay đã làm, đúng như đã làm chứ không phải như được lệnh, ví dụ `acts: [{ by: "button", do: "press" }]`. Việc không được báo thì đối với agent là chưa làm.
- **Báo cáo là một datum** ([src/loop/acts.ts](src/loop/acts.ts)): vào qua tagging-gate trên kênh riêng của thân, có đủ bốn tag cố định và bốn tag mở, chạy đủ T1–T8, và T2 cho biết đó là việc của ai.
- **Mind học gì** (§6.6, `OWN_ACT_LAW`): chỉ việc T2 nhận là của agent mới được học là đã làm. Việc T2 nói là của bên khác, chẳng hạn tay bị đẩy, là một thứ trả về như mọi thứ khác. Khi T2 chưa vạch xong ranh giới, hoặc khi giác quan đang dừng nên không có báo cáo, thì không học là đã làm, cũng không học là không làm.
- **Việc của chính agent không phải là thứ trả về:** không có kỳ vọng nào về nó, nó không trả lời thay cho region, và T7 không đòi nó quay lại.
- **Đo được:** một cái đèn sáng nhờ nút bấm, tay trượt một phần ba số lần. Học từ lệnh thì đoán đúng 455 trên 600 lần và không khá lên (300 lần cuối đúng 230). Học từ báo cáo thì đúng 590, và 300 lần cuối đúng cả. Kết quả như nhau với model đứng sẵn và Geera-1. Khi tay không trượt, số lần đúng giảm từ 591 xuống 590, vì việc làm trước khi T2 vạch xong ranh giới không được học.
- **Thay đổi trong log:** trường `did` của con dấu, thêm trong ngày và chưa phát hành, được bỏ. Trường `changes` nay nêu cả datum của báo cáo.
- **Checker** ([src/conformance/own-acts.ts](src/conformance/own-acts.ts)): mỗi báo cáo phải là một datum đã vào trong đúng chu kỳ đó, giữ đúng việc con dấu nói, bởi một tay host đã khai, và phải có nhãn cho biết là việc của ai.
- **Còn lại:** host nhận lệnh, làm mà không báo thì log không phân biệt được với không làm. Và chưa có gì khiến mind cảm nhận rằng tay mình không nghe lệnh.
- **Test:** thêm 6, tổng cộng 720.

### fix: T2 nhận ra việc agent tự làm, và log giữ nhãn của từng thay đổi
**Commit:** `65a320a`

Plone hỏi hành động của agent có đi qua T2 như hành động tự thân không, và câu hỏi đó làm lộ ra lỗi. Plone duyệt cách sửa ngày 2026-12-23.

- **Lỗi thứ nhất:** T5 phát lệnh trong một lớp bọc nội bộ (`{ kind: "test", action }`), còn host nhận lệnh đã bỏ lớp bọc. T2 so thay đổi với dạng còn bọc, nên khi host báo lại đúng việc đã làm thì T2 gắn nhãn `ENV_PUSHED`, tức là do region gây ra. Nay T2 so được với cả hai dạng.
- **Lỗi thứ hai, tìm thấy khi sửa lỗi thứ nhất:** cửa sổ so khớp chỉ giữ 8 lần phát gần nhất và đếm cả những lần mind ghi vào store. Trong phép thử với 12 thứ cùng trả về, 16 trên 20 việc agent tự làm bị gắn nhãn sai, kể cả khi host báo ở dạng còn bọc. Nay mọi lần phát của chu kỳ trước đều được so, bao nhiêu cũng vậy, và việc ghi vào store không chiếm chỗ trong cửa sổ. Phép thử đó nay đúng 20 trên 20.
- **Nhãn vào log:** con dấu của mỗi chu kỳ ghi từng thay đổi kèm nhãn của nó (trường mới `changes`). Trước đây nhãn chỉ tồn tại trong lúc chạy. Trong hai phép đo 200 chu kỳ, phần này chiếm 2% và 3% dung lượng log.
- **Checker** ([src/conformance/agency.ts](src/conformance/agency.ts)): không thay đổi nào còn `UNDECIDED` sau khi ranh giới đã được vạch; việc agent phát ra ở chu kỳ trước không được nói là của bên khác; nhãn `SELF_WRITTEN` và `HOST_REACTED` phải có lần phát hoặc phản ứng tương ứng trong log. Log cũ chưa có trường này thì không bị hỏi.
- **Khai báo:** cách so khớp là một lựa chọn được khai trong manifest (`AGENCY_MATCH`).
- **Luật:** protocol v0.4.1 §6.3 T2, §6.4, §9, §13 tiêu chí 6, và spec v11.
- **Còn lại:** nhãn là của thay đổi mà host báo về. Việc agent đã làm mà host không báo thì không có nhãn nào.
- **Test:** thêm 5, tổng cộng 714.

### feat: host khai báo agent làm được gì, và mind học cả từ việc mình làm lẫn việc không làm
**Commit:** `2295c95`

Trước đây mind chỉ học từ những gì region trả về. Một cái đèn chỉ sáng khi agent bấm nút thì đối với nó là một cái đèn sáng tắt không theo trật tự nào. Plone duyệt ngày 2026-12-23.

- **Khai báo** (protocol §4, `host.effectors`): thân agent có tay nào và làm được gì, ví dụ `{ id: "button", does: ["press"] }`. Không được nói làm vậy thì điều gì sẽ đến, vì đó là thứ agent phải tự gặp (INV-5). Cổng khởi động từ chối khai báo nói thêm bất cứ điều gì khác. Mỗi lần khởi động đều ghi lại khai báo.
- **Học từ việc mình làm** (protocol §6.6, `OWN_ACT_LAW`): mỗi việc mind đã làm và đã tới được region, cùng mỗi chu kỳ mà một tay đã khai không làm gì, đều nằm trong những điều đã xảy ra. Cả hai lấy từ con dấu của chu kỳ (trường mới `did`), nên dựng lại được từ store sau khi khởi động lại. Việc bị giữ lại không tính là đã làm. Thứ region trả về dưới tên một việc của agent cũng không được tính (INV-6).
- **Vì sao phải ghi cả lúc không làm gì:** khi đèn sáng trễ một chu kỳ sau lúc bấm, chỉ ghi việc đã làm thì đoán đúng 210 trên 600 lần, ghi cả lúc đứng yên thì đúng cả 600. Khi đèn sáng ngay sau lúc bấm thì trước đây đúng 79 trên 600, nay đúng cả 600.
- **Không đổi:** dạng của một phỏng đoán và file Geera-1.
- **Checker** ([src/conformance/own-acts.ts](src/conformance/own-acts.ts)): mỗi việc mà con dấu nói mind đã làm phải khớp với một lần phát ra của mind trong chu kỳ đó, và đã tới được region.
- **Plone đã quyết, chưa dựng:** việc chọn hành động thuộc phần của mind ở lại, không thuộc model; và khi không còn gì gây bất ngờ thì agent theo bài *Aviplestos*.
- **Test:** thêm 10, tổng cộng 709.

### docs: Geera là model dựng cho agent chạy bằng dil-core, Geera-1 là bản thử nghiệm số 1
**Commit:** `794e672`

Các mục trước viết về Geera như một model chỉ để tham khảo. Plone đính chính ngày 2026-12-23.

- **Đối với dil-core:** Geera là model Plone phát triển và sẽ dùng cho các agent hoạt động bằng dil-core, để dil-core chạy được mà không phụ thuộc một model thuê hay một model có sẵn dữ liệu bên ngoài. Geera-1 là bản thử nghiệm số 1, và sẽ còn nâng cấp.
- **Đối với người đọc:** Geera-1 là để tham khảo và chạy thử.
- **Không đổi:** code không tự đặt model nào. Người giám hộ đặt model đầu tiên (§9).
- **Lời nhắc trong tài liệu của Geera-1:** theo §9 hiện nay, có bản tốt hơn không phải là lý do để thay model. Agent đã khởi động bằng Geera-1 sẽ ở lại với nó, nên chỉ nên dùng nó để thử.

### docs: lõi viết bằng TypeScript, model và cầu nối viết bằng ngôn ngữ nào cũng được
**Commit:** `ebd45f9`

Luật "chỉ TypeScript" có từ commit đầu tiên (`21e8834`), và không nơi nào còn đọc được có ghi lý do. Plone duyệt thay luật ngày 2026-12-23.

- **Luật mới** (AGENTS.md): lõi trong `src/` viết bằng TypeScript, để một lệnh kiểm được toàn bộ. Model và cầu nối viết bằng ngôn ngữ nào cũng được, miễn chạy bên trong host, được giữ theo digest, và mọi trao đổi được ghi lại. Geera-1 không còn là ngoại lệ.
- **README** nói cách gọi một model viết bằng ngôn ngữ khác: qua một module JavaScript ngắn, chương trình được khai trong danh sách file, trao đổi được báo qua `exchanged` với địa chỉ là một URL ở `localhost`. Đã thử với một model Python nhỏ; Java chưa thử.
- **Hai giới hạn hiện nay:** chưa có cách hỏi một chương trình đang chạy sẵn, và digest không phủ môi trường chạy cùng thư viện của ngôn ngữ đó. Hai việc này đợi làm cùng cầu nối.
- **Sửa số test trong README:** 699, trước ghi 696.

### feat: kèm Geera-1, model tham khảo của tác giả
**Commit:** `87be62a`

Geera-1 là model suy luận do Plone đặt tên, được dựng và thử ở một thư mục riêng. Plone duyệt chép vào dil-core ngày 2026-12-23.

- **Là gì** ([src/mind/models/geera-1.js](https://github.com/PloneMraz/dil-core/blob/87be62a/src/mind/models/geera-1.js)): một file quy tắc đọc được, không trọng số, không dữ liệu huấn luyện. Bằng nó, mind gộp bằng chứng của các phỏng đoán, suy qua nhiều bước, và suy ngược về nguyên nhân.
- **Không tự được dùng.** Khi chưa ai đặt model, agent vẫn suy luận bằng model đứng tạm. Người giám hộ chọn model đầu tiên, và người chọn chịu trách nhiệm về lựa chọn đó.
- **Cách nạp:** `loadModel` với đường dẫn `dil-core/models/geera-1.js`. Gói npm có kèm file này.
- **Tài liệu** ([src/mind/models/README.md](src/mind/models/README.md)): cách đặt, số đo, và những gì nó không làm được. Nó không đề xuất hành động nào.
- **Ngoại lệ cho luật "chỉ TypeScript"** (AGENTS.md): một model là một file JavaScript được giữ theo digest, nên được chép nguyên từng byte. File này không được sửa nữa. Bản tốt hơn sẽ là một file khác, mang số khác. Một test giữ file đúng digest, và `.gitattributes` không cho git đổi dấu xuống dòng của nó.
- **Kiểm chứng:** 699 test qua, thêm ba test mới.

### fix!: một mind vừa học vừa suy luận, model là bộ phận nó dùng để suy luận
**Commit:** `4ff5430`

Plone đọc bản báo cáo và nhận ra mind và model được viết như hai cá thể tranh nhau xử lý dữ liệu. Lối viết đó đã vào cả luật: §6.6 nói việc học là của mind, suy luận là của model, và model không được giữ lại điều đã học. Như vậy trái với §9, nơi nói model là một cơ chế của mind và cái suy nghĩ là mind.

- **Viết lại, không đổi cách chạy:** protocol §6.6 (cùng một câu ở §9, tag I và J), spec v11, AGENTS.md, CONTEXT.md, README và các chú thích trong code. Mind học, và mind suy luận bằng model, không bằng gì khác.
- **Ranh giới còn lại** nằm bên trong mind, giữa bộ phận thay được và phần ở lại khi thay. Nó có mặt để khi đổi model, agent không mất điều đã học và không đổi cách học.
- **Khi không có kết luận:** luật nay đặt yêu cầu lên mind. Phỏng đoán đã nói được điều sẽ đến thì mind phải đi tới một kết luận. Nếu vẫn không có thì nhật ký ghi như vậy, và chỗ trống không được lấp bằng cách khác.
- **Quy tắc viết** trong AGENTS.md: không viết về mind và model như hai bên chia việc, giành việc hay giấu nhau.
- **Thay đổi phá vỡ:** trường `keptBack` trong nhật ký (thêm cùng ngày, ở `51ba94f`) đổi tên thành `unconcluded`, và báo cáo của mind cũng vậy. Nhật ký đã ghi bằng tên cũ không được đọc theo tên mới. Vài luật khai báo trong manifest đổi lời (`LEARNING_LAW`, `REASONING_LAW`), không đổi nghĩa.
- **Kiểm chứng:** 696 test qua. Một test phải sửa vì so theo câu báo lỗi cũ.

### feat!: toàn bộ suy luận thuộc về model, có một model tối thiểu đi kèm
**Commit:** `51ba94f`

Trước đây mind tự chọn giữa các phỏng đoán của nó, và chỉ hỏi model khi không phỏng đoán nào lên tiếng hoặc chúng nói khác nhau. Cách chia này đến từ dil-arc3, nơi model là model ngôn ngữ và chỉ được hỏi khi không gì khác thấy trước được một bước. Như vậy có hai nơi suy luận, và model tốt hơn chỉ cải thiện được một nơi. Plone quyết ngày 2026-12-23: đưa toàn bộ suy luận về model.

- **Một câu hỏi duy nhất** (`Model.concludes`, [src/mind/reasoning.ts](src/mind/reasoning.ts)): điều gì sẽ đến. Model tự lo cách đi tới câu trả lời. Mind không tự kỳ vọng gì từ điều đã học bên cạnh câu trả lời đó.
- **Việc học vẫn của mind** ([src/mind/learning.ts](src/mind/learning.ts)): mind vẫn đem từng phỏng đoán đối chiếu với điều trả về. Nó tìm phỏng đoán mới khi không phỏng đoán đáng tin nào nói đúng, nên model không ảnh hưởng tới điều học được.
- **Model không được giữ lại điều đã học:** nếu một phỏng đoán đã nói điều sẽ đến mà model không cho kết luận dùng được, lần trả về đó được ghi là không lường trước, kèm tên các phỏng đoán đã lên tiếng (`keptBack`). Mind không trả lời thay. Bộ kiểm tuân thủ đọc được trường này.
- **Model đứng tạm** ([src/mind/models/standing.ts](src/mind/models/standing.ts), `STANDING_MODEL_LAW`): khi chưa ai đặt model, một luật ngắn suy luận thay, theo phỏng đoán gần đây đúng nhiều nhất, chỉ đi một bước. Đây chính là luật mind vẫn dùng trước giờ. Nó là một phần của bản cài đặt, không phải model đầu tiên theo §9: nhật ký vẫn ghi là chưa đặt model nào, và người giám hộ vẫn đặt được model đầu tiên một lần.
- **Luật:** protocol §6.6, §9, tag I và J; spec v11.
- **Thay đổi phá vỡ:** `Model` bỏ `follows`, `ledTo`, `weighs`, và bắt buộc có `concludes`. `loadModel` từ chối model không có hàm này. Kiểu `Dispute` không còn.
- **Số đo**, cùng 22 thế giới như mục dưới, model đứng tạm: thế giới có quy luật 3184 đúng, 312 sai (trước thay đổi này: 3193 và 305); thế giới ngẫu nhiên gần như không đổi. Mức giảm nhỏ đến từ cách mới để biết khi nào cần tìm thêm.
- **Kiểm chứng:** 696 test qua.

### fix: phỏng đoán chỉ được nhận khi bằng chứng mạnh hơn sự may rủi
**Commit:** `2b9447c`

Mind dò rất nhiều phỏng đoán trên 64 lần trả về gần nhất, nên luôn có vài cái khớp do may, và cái được chọn vì khớp thì trông đúng trên chính những lần đã dùng để chọn nó. Luật cũ không hỏi phỏng đoán đó đúng do may bao nhiêu phần. Với một đồng xu, mind nhặt khoảng 70 phỏng đoán sau 200 lần tung, cái nào về sau cũng chỉ đúng một nửa, và cứ khoảng hai lần tung thì để lại một vết sẹo. Protocol §6.6 đã nói một thứ không có trật tự để sẹo như thế thì không dạy được gì. Plone duyệt sửa ngày 2026-12-23.

- **So với may rủi** ([src/mind/evidence.ts](src/mind/evidence.ts), `FINDING_LAW`): một phỏng đoán được đặt cạnh mức nó vẫn đúng dù không có quy luật nào, tức là mức giá trị nó nói vẫn thường đến.
- **Càng xa càng phải trả giá:** mỗi bước nhìn lại đòi bằng chứng mạnh gấp đôi, mỗi điều kiện đòi thêm theo số thứ đang có trong tầm tay. Phần này thay cho luật "đúng ít nhất bằng số bước nhìn lại". Vẫn phải đúng ít nhất hai lần, và quá nửa trong bốn lần gần nhất.
- **Phỏng đoán tốt nhất** là cái còn dư nhiều bằng chứng nhất, không còn là cái có tỉ lệ đúng cao nhất.
- **Hằng số mới:** `MIND_RULE_BEFORE` (4 đúng, 1 sai), có trong manifest.
- **Số đo**, không có model, mỗi thế giới 8 lần chạy, mỗi lần 200 lần trả về; mỗi ô là tổng của các số trung bình:

| | Đúng | Sai | Không lường trước | Phỏng đoán trong kho |
|---|---|---|---|---|
| 4 thế giới ngẫu nhiên, trước | 329 | 436 | 35 | 499 |
| 4 thế giới ngẫu nhiên, sau | 125 | 178 | 498 | 60 |
| 18 thế giới có quy luật, trước | 3199 | 341 | 61 | 876 |
| 18 thế giới có quy luật, sau | 3193 | 305 | 102 | 166 |

- **Cái giá:** quy luật yếu khó được nhận ra hơn. Thế giới có ba dấu hiệu, dấu hiệu tốt nhất đúng 80%, giảm từ 145 xuống 135 lần đúng. Với 64 lần trả về, quy luật chỉ đúng khoảng 70% rất khó phân biệt với may rủi. Vài quy luật chắc chắn được học muộn hơn một đến ba lần trả về.
- **Test đã chỉnh:** test "càng xa càng phải đúng nhiều lần" được viết lại theo luật mới; năm test khác cần thêm vài lần trả về, hoặc một thế giới khác, vì mind học muộn hơn hay không còn nhặt phỏng đoán về đồng xu.
- **Kiểm chứng:** 695 test qua, trong đó 2 test mới.

### fix: lượt nghĩ thuộc về thứ đã chờ lâu nhất, không thuộc về thứ host liệt kê trước
**Commit:** `8e2c9c2`

Mỗi chu kỳ mind có một lượt nghĩ cho những gì nó không lường trước. Một thứ thay đổi ngẫu nhiên thì lần nào cũng không lường được, nên nếu host liệt kê nó trước, nó chiếm hết lượt. Thứ có quy luật đứng sau không bao giờ được nghĩ tới. Plone duyệt sửa ngày 2026-12-23.

- **Hàng chờ** ([src/mind/waiting.ts](src/mind/waiting.ts), `THOUGHT_ORDER_LAW`): thứ không được nghĩ tới sẽ chờ, giữ nguyên chỗ, và chờ với lần trả về mới nhất bị bỏ lại. Lượt kế tiếp thuộc về thứ đứng đầu. Điều sai với thứ đã học và điều không lường trước vẫn có lượt riêng, mỗi loại một hàng.
- **Thứ mới gặp một lần** chưa có gì để tìm, nên chỉ dùng lượt khi không ai chờ.
- **Số lượt nghĩ mỗi chu kỳ không đổi.** Mind không chọn theo thứ có vẻ đáng nghĩ hơn, vì trước khi tìm thì chưa có gì cho biết điều đó.
- **Ghi lại:** `passedOver` giờ nêu cả những gì không lường trước (`unforeseen`). Trường mới `takenUp` nêu thứ từng bị bỏ lại và nay đã được nghĩ tới. Khi khởi động lại, mind dựng lại hàng chờ từ hai trường này.
- **Số đo**, 80 chu kỳ, 5 lần chạy với số ngẫu nhiên khác nhau, đếm số lần không đoán đúng:

| Thế giới | Trước | Sau |
|---|---|---|
| Ba thứ ngẫu nhiên, rồi một chu trình ba bước | 80, 80, 80, 80, 80 | 6, 6, 6, 6, 6 |
| Nhiệt độ ngẫu nhiên, rồi quạt chạy khi trên 30 | 26, 11, 60, 52, 19 | 9, 9, 10, 8, 12 |
| Đồng xu, rồi đèn đổi luân phiên | 5, 9, 5, 6, 5 | 5, 5, 5, 6, 5 |
| Đồng xu, rồi đèn đổi quy luật giữa chừng | 10, 15, 11, 13, 11 | 11, 12, 10, 14, 12 |

- **Giới hạn đã biết:** chờ theo lượt thì càng nhiều thứ cùng chờ, mỗi thứ càng lâu tới lượt.
- **Kiểm chứng:** 693 test qua, trong đó 6 test mới ([src/mind/waiting.test.ts](src/mind/waiting.test.ts)), có một test dừng rồi chạy lại ở nhiều chỗ khác nhau.

### feat!: việc học thuộc hẳn về mind, model chỉ suy luận
**Commit:** `6dbe96a`

Trước đây mind hỏi model ba câu: điều gì lặp lại, lần đúng khác lần sai chỗ nào, cái gì thay được cho cái gì. Cả ba đều là việc học, nên đổi model là đổi luôn thứ agent học được. Plone chốt ngày 2026-12-23: model chỉ dùng để suy luận.

- **Mind tự tìm quy luật** ([src/mind/finding.ts](src/mind/finding.ts), `FINDING_LAW`): bắt đầu từ phỏng đoán đơn giản nhất, chỉ thêm điều kiện khi va chạm. Một phỏng đoán phải đúng ít nhất hai lần, và ít nhất bằng số bước nó nhìn lại.
- **Không cần model vẫn học:** `createMind()` giờ tự học. Trước đây nó chỉ chờ thứ vừa trả về lặp lại.
- **Model được hỏi ba câu suy luận** ([src/mind/reasoning.ts](src/mind/reasoning.ts), `REASONING_LAW`): điều gì theo sau (`follows`), điều gì hẳn đã xảy ra (`ledTo`), và khi các phỏng đoán nói khác nhau thì cái nào có cơ sở hơn (`weighs`).
- **Kết luận không phải điều đã học:** nó phải nêu dựa trên phỏng đoán nào, không được đưa vào thứ agent chưa gặp, và không được ghi vào kho như điều đã học. Mind có tìm phỏng đoán mới hay không là do điều đã học quyết định, không do kết luận.
- **Số lần đúng và sai:** model được xem số của từng phỏng đoán, nhưng không được cho biết kết luận của chính nó đúng sai thế nào như một thước đo.
- **Ghi lại:** `passedOver` có thêm lý do `learned-already`: kết luận sai, còn điều đã học thì đoán đúng.
- **Số phỏng đoán lấy mỗi lần nghĩ** (`MIND_TAKEN_PER_THOUGHT`) giảm từ 8 xuống 1. Đã thử 1, 2, 3 và 8: mức 1 nhặt ít trùng hợp ngẫu nhiên nhất mà học không kém đáng kể.
- **Luật:** protocol §6.6 và tag J; spec v11.
- **Thay đổi phá vỡ:** `Model` bỏ `repeats`, `differs`, `alike`. `loadModel` từ chối model còn các hàm đó.
- **Giới hạn đã biết:** mỗi chu kỳ chỉ có một lượt nghĩ cho những gì không lường trước, nên một thứ ngẫu nhiên đến trước có thể làm thứ có quy luật đến sau học rất chậm. Người đề xuất hành động (`propose`) vẫn là model, chưa chốt.
- **Kiểm chứng:** 687 test qua.

## [Unreleased] — 2026-12-22

### feat!: khóa cấp theo ủy quyền không tồn tại lâu hơn ủy quyền đó
**Commit:** `0114113`

Mục ngay dưới mới xử lý việc agent rút một delegate. Còn ba trường hợp khác mà khóa vẫn sống lâu hơn ủy quyền. Plone duyệt sửa cả ba ngày 2026-12-22.

- **Delegate tự thôi vị trí:** khóa đọc và khóa sửa của người đó kết thúc ngay.
- **Ủy quyền có thời hạn:** lời xin mở kho dài hơn phần thời hạn còn lại bị từ chối, và thông báo nêu rõ ủy quyền kết thúc lúc nào. Code không tự rút ngắn, vì người xin chỉ nhận về một khóa nên sẽ không biết.
- **Ủy quyền mới thay ủy quyền cũ:** khi người được ủy quyền xác nhận, mọi khóa cấp theo ủy quyền cũ kết thúc, kể cả khi quyền mới giống quyền cũ. Trước lúc xác nhận, ủy quyền cũ và khóa của nó vẫn còn.
- **Ghi lại:** bản ghi `delegate-answer` (xác nhận hoặc thôi vị trí) có thêm trường `ends`, nêu từng khóa đã kết thúc.
- **Luật** (protocol §9 *Delegation*, §13 tiêu chí 6; spec v11): bốn trường hợp gộp thành một quy tắc chung.
- **Bộ kiểm** ([src/conformance/delegated-openings.ts](src/conformance/delegated-openings.ts), trước là `taken-back.ts`): đọc cả bốn trường hợp từ log, chỉ xét phần viết theo v0.4.1.
- **Thay đổi phá vỡ:** log v0.4.1 có từ trước, trong đó một khóa sống lâu hơn ủy quyền của nó, sẽ không đạt §13.6.
- **Kiểm chứng:** 674 test qua, trong đó 3 test mới, mỗi trường hợp một test ([src/runtime/opening.test.ts](src/runtime/opening.test.ts)).

### feat!: rút một delegate thì khóa đọc và khóa sửa của người đó kết thúc ngay
**Commit:** `c3c8fb5`

Trước đây, delegate bị agent rút thì không mở kho mới được nữa, nhưng khóa đã cấp vẫn dùng được đến hết hạn. Plone duyệt sửa luật và code ngày 2026-12-22.

- **Luật** (protocol §9 *Delegation*, §13 tiêu chí 6; spec v11): rút một delegate thì mọi lần mở kho theo ủy quyền đó kết thúc ngay, cả đọc lẫn sửa. Bản ghi việc rút phải nêu từng khóa đã kết thúc.
- **Không ảnh hưởng tới consent:** nếu agent tự mở kho cho chính người đó bằng consent thì lần mở ấy vẫn còn, vì đó là một quyết định khác của agent.
- **Code** ([src/runtime/openings.ts](src/runtime/openings.ts), [src/runtime/daemon.ts](src/runtime/daemon.ts)): bản ghi `delegation` khi rút có thêm trường `ends`. Phần đang đọc dở cũng đóng lại ngay.
- **Bộ kiểm** ([src/conformance/delegated-openings.ts](src/conformance/delegated-openings.ts)): báo hỏng khi việc rút không nêu khóa còn hạn, hoặc nêu khóa không thuộc ủy quyền đó. Chỉ xét phần log viết theo v0.4.1.
- **Thay đổi phá vỡ:** log v0.4.1 có từ trước, trong đó một delegate bị rút khi khóa còn hạn, sẽ không đạt §13.6.
- **Kiểm chứng:** 671 test qua, trong đó 2 test mới ([src/runtime/opening.test.ts](src/runtime/opening.test.ts)), một test cho host dừng ở giữa.

### fix: lần mở kho vẫn còn hiệu lực sau khi host dừng rồi chạy lại
**Commit:** `95cb4c2`

Guardian mở kho, host dừng rồi chạy lại, guardian mở tiếp khi lần trước chưa hết hạn: log bị báo hỏng ở §13.6. Nguyên nhân là khóa đọc đang có hiệu lực chỉ nằm trong RAM. Plone duyệt sửa ngày 2026-12-22.

- **Đọc lại từ log** ([src/runtime/openings.ts](src/runtime/openings.ts)): khóa cũ dùng được đến hết hạn dù host đã dừng ở giữa, và lần mở sau ghi rõ nó kết thúc khóa nào.
- **Quyền của guardian đi theo vị trí:** nếu lúc khởi động, vị trí đó là người khác hoặc bỏ trống thì khóa cũ không mở được nữa.
- **Kho có từ trước bản sửa này:** các khóa cũ không được khôi phục, chỉ được ghi là đã kết thúc khi có lần mở mới.
- **Bộ kiểm §13.6** ([src/conformance/checker.ts](src/conformance/checker.ts)): khi agent từ chối guardian và việc đó đã có hiệu lực, khóa của guardian đã kết thúc. Bộ kiểm trước đây bỏ sót điều này và báo sai lần mở kho sau đó của delegate.
- **Bỏ sót một vòng:** nếu có người sửa dữ liệu từ bên ngoài sau vòng cuối rồi host dừng, lần khởi động sau nhảy qua một số vòng và log bị hở. Đã sửa trong [src/runtime/daemon.ts](src/runtime/daemon.ts).
- **Kiểm chứng:** 669 test qua, trong đó 3 test mới ([src/runtime/opening.test.ts](src/runtime/opening.test.ts)). Chạy ví dụ README năm lần liền trên cùng một kho, §13.6 không còn báo hỏng.

### fix!: lần đầu gặp một thứ mà kho chưa có gì về nó là một mismatch
**Commit:** `0435149`

Protocol §5 đã nói từ trước: thứ mà kho chưa có gì về nó thì điều đang được chờ là "không có gì đến". Code lại coi lần đến đầu tiên là đúng như mong đợi. Plone duyệt sửa ngày 2026-12-22.

- **T5** ([src/loop/layers/t5.ts](src/loop/layers/t5.ts), `NEVER_MET_LAW`): lần đầu một thứ đến thì để lại scar, đúng một lần, dù T5 chạy luật nào. Không áp dụng khi agent đã chờ sẵn thứ đó, hoặc khi kho đã có dữ liệu về nó.
- **Đã gặp mà chưa đoán được** vẫn chỉ ghi "chưa biết" (`unforeseen`), không để lại scar.
- **Lời của keeper không tính:** đó không phải điều vùng tương tác trả về. T7 vốn cũng đã bỏ qua kênh này.
- **Không tính vào độ đa dạng nguồn va chạm** (tiêu chí 5 và 7, bộ theo dõi đa dạng; [src/conformance/first-meetings.ts](src/conformance/first-meetings.ts)): một thứ mới chỉ xuất hiện thì chưa cho thấy nó có thể phản bác agent. Nếu tính, chỉ cần hai thứ xuất hiện là tiêu chí 5 đã đạt.
- **Thay đổi phá vỡ:** những vòng đầu có thêm scar, nên commit tự động đến sớm hơn.
- **Tài liệu:** luật §6.6 và spec §6.4 tách rõ hai trường hợp; log mẫu trong README được chạy lại.
- **Kiểm chứng:** 666 test qua, trong đó 7 test mới ([src/loop/never-met.test.ts](src/loop/never-met.test.ts)). Các test cũ giả định lần đầu không va chạm đã được sửa theo luật.

### feat!: việc học là của mind, model chỉ tính toán
**Commit:** `70602db`

Plone duyệt bản nháp ngày 2026-12-22. Lý do của Plone: thay model thì cách agent học bằng trải nghiệm không được đổi theo, và một model học bằng thưởng/phạt sẽ mâu thuẫn với dil-core.

- **Phỏng đoán nằm trong kho** ([src/mind/guess.ts](src/mind/guess.ts)): "khi [các điều kiện] thì chờ [vật nào, giá trị gì]", kèm số lần đúng/sai và dữ liệu đã dẫn tới nó. Điều kiện dùng sáu phép so: giống, khác, lớn hơn, nhỏ hơn, trước, sau. Dạng này là của mind, nên model nào đến sau cũng dùng được.
- **Mind học** ([src/mind/learning.ts](src/mind/learning.ts)): chờ theo phỏng đoán gần đây đúng thường xuyên nhất, để điều trả về cho biết đúng hay sai, và hỏi model khi sai hoặc khi chưa biết. Phỏng đoán gần đây sai nhiều hơn đúng thì được để riêng, không xóa.
- **Model chỉ còn ba câu để trả lời khi học:** điều gì lặp lại (`repeats`), lần đúng khác lần sai ở đâu (`differs`), thứ nào thay được cho nhau (`alike`). Gợi ý chỉ được nhận khi khớp với điều đã xảy ra và không nêu thứ agent chưa gặp.
- **"Chưa biết"** được ghi vào log (`unforeseen`), không tính là đúng cũng không tính là sai.
- **Luật** (protocol §6.6, spec §6.4, thêm tag J): model không được tự học khi vòng lặp chạy; không thưởng/phạt; số đếm chỉ để chọn tin phỏng đoán nào, không để chọn làm gì.
- **Thay đổi phá vỡ:** `Model` bỏ `expect`, `observe`, `think`, `silent`, `thinkOnSilence`, `acknowledge`; `loadModel` từ chối model còn tự mong đợi hoặc tự học. Hành động vẫn do model đề xuất (`propose`, `proposeOnSilence`) và mind ra lệnh.
- **Các số tự chọn, chỉnh được, không suy ra từ đâu** ([src/mind/decisions.ts](src/mind/decisions.ts)): xét 16 lần gần nhất, nhận gợi ý theo 4 lần gần nhất, cho model xem 64 điều gần nhất, mỗi lần nghĩ nhận tối đa 8 gợi ý.
- **Giới hạn:** số phải khớp tuyệt đối; chưa học từ sự im lặng; thứ không đoán được đứng đầu danh sách có thể chiếm lượt nghĩ của thứ khác; log dài thêm theo mỗi lần một phỏng đoán được xét; model đề xuất hành động vẫn đọc được kho, kể cả số đếm.
- **Chỗ code chưa theo luật, có từ trước (đã sửa ở mục trên):** protocol §5 nói rằng thứ mà kho chưa có gì về nó mà vẫn đến thì là một mismatch. Code chưa làm vậy, và README ghi rõ điều này.
- **Kiểm chứng:** 659 test qua. Phần học được thử với vài quy tắc cố định viết cho test, chưa thử với model tư duy nào.

### feat: quy trình thay model, gồm báo cáo, hai lần đồng thuận, chạy thử và thời hạn chờ
**Commit:** `eac709c`

Bước 2 của việc thay model, Plone duyệt ngày 2026-12-22, kèm hai con số: chạy thử ít nhất một ngày và chờ một ngày sau lần đồng thuận thứ hai, đều tính theo thời gian vòng lặp chạy.

- **Agent** đi từng bước bằng hành vi gửi cho keeper của nó: `report-model`, `answer-model`, `propose-model`. Mỗi bước phải nêu dữ liệu đã dẫn tới nó (`builtFrom`), thiếu thì bị từ chối.
- **Guardian** đi từng bước ở cửa keeper (`stepOnModel`), có chữ ký và xác thực danh tính. `dil-keeper` thêm bốn lệnh: `model-digest`, `model-report`, `model-answer`, `model-propose`.
- **Báo cáo** không có minh chứng kiểm lại được thì bị từ chối. Các bước của chính quy trình này không được tính là minh chứng. Code không đo và không phán thế nào là hỏng.
- **Chạy thử** (`tryModel`, [src/loop/layers/trial.ts](src/loop/layers/trial.ts)): model mới nhận bản sao của những gì model cũ nhận. Câu trả lời của nó chỉ vào log, kể cả khi nó lỗi.
- **Thay:** hết thời hạn thì commit ngay, và lần khởi động sau đó với model mới mới là lúc thay. Trước lúc ấy bên nào cũng rút lại được. Đổi guardian thì đồng thuận của người cũ mất hiệu lực.
- **Recovery** mang về model của đúng chỗ nó quay lại, nên có thể hoàn tác một lần thay nhưng không tạo ra được lần thay nào.
- **Backup** giữ mọi model log có nêu. Host giữ bản sao niêm phong của các model liên quan tới một lần thay, để ghi lại đủ backup khi đổi người giữ khóa.
- **Checker** xét lại từng bước chỉ từ log ([src/conformance/named-models.ts](src/conformance/named-models.ts)), bằng cùng một phép cân với daemon ([src/runtime/replacing.ts](src/runtime/replacing.ts)).
- **Luật được làm rõ** (protocol §9, §13): người báo cáo coi như đã đồng ý với báo cáo của mình; thời hạn chờ không tính lúc tâm trí bị dừng; việc thay diễn ra ở "một lần khởi động sau thời hạn", không bắt buộc là lần đầu tiên; đang có recovery thì vẫn rút lại đồng thuận được.
- **Giới hạn:** code của model chạy thử có toàn quyền của host ngay từ đầu, trước khi ai đồng ý. Trạng thái riêng của nó mất khi khởi động lại, nhưng thời gian đã thử vẫn được tính. Transducer ở T3 chưa nằm trong quy trình này.
- **Kiểm chứng:** 649 test qua, trong đó 13 test mới ([src/runtime/replace-model.test.ts](src/runtime/replace-model.test.ts)). Các test dùng model giả đơn giản, chưa thử với model tư duy nào.

### feat!: cố định model bằng digest; vòng lặp không khởi động với model khác
**Commit:** `ade2d6d`

Bước 1 của việc thay model, Plone duyệt ngày 2026-12-22. Bước này giữ model đứng yên. Quy trình thay (báo cáo, hai lần đồng thuận, chạy thử, thời hạn chờ) chưa có code.

- **Nạp từ tệp:** `loadModel` (và `loadRule` cho quy tắc của T5) đọc tệp, tự tính digest, rồi chạy đúng những byte vừa đọc ([src/mind/load.ts](src/mind/load.ts), [src/store/held-model.ts](src/store/held-model.ts)). Code của model phải gói trong một tệp.
- **Log:** mỗi lần khởi động ghi trường `models`, gồm tên, digest và từng tệp; hoặc ghi danh sách rỗng khi chưa có model.
- **Từ chối:** model khác, thiếu model, hoặc trên kho thật mà model không có digest thì vòng lặp không khởi động. Lần thử sai để lại bản ghi `turned-away` nếu log đã có, và agent được báo ở lần khởi động kế tiếp.
- **Chỗ trống:** agent khởi đầu không có model thì được đặt model đầu tiên một lần. Recovery về trước lúc đó không mở lại chỗ trống, nếu không thì recovery thành đường vòng để chọn model. Điều này đã thêm vào luật (protocol §9, spec §9).
- **Backup** giữ tệp model, chia mảnh 16 MiB, niêm phong như các phần khác. `dil-keeper open-backup` ghi chúng ra. Recovery sang host khác kiểm model trước khi nhận log.
- **Checker** thêm một phép kiểm ở tiêu chí 6 ([src/conformance/named-models.ts](src/conformance/named-models.ts)).
- **Phá tương thích:** trên kho thật, model hoặc quy tắc T5 truyền vào dưới dạng đối tượng thì không khởi động được nữa. Log v0.4.1 thử nghiệm viết trước thay đổi này không có `models` nên không đạt tiêu chí 6. Log v0.4.0 vẫn được xét theo luật của nó.
- **Giới hạn:** digest chỉ phủ các tệp được khai. Code của model tự mở tệp khác thì không phát hiện được. Transducer ở T3, chỗ của cầu nối sau này, chưa được ghi digest. Ai sửa được chính dil-core trên máy thì gỡ được phép chặn.
- **Kiểm chứng:** 636 test qua, trong đó 8 test mới ([src/runtime/model.test.ts](src/runtime/model.test.ts)).

### feat: thay model phải có báo cáo hỏng và sự đồng thuận của cả agent lẫn guardian
**Commit:** `c1123d7`

Plone quyết ngày 2026-12-22. Guardian thiết lập model đầu tiên. Từ đó về sau không bên nào thay model một mình được, vì từ bên ngoài không thể xác định chắc chắn guardian muốn sửa hay muốn biến đổi agent, cũng như agent tự muốn thay hay do nghe lời người khác. Mới là luật, chưa có code.

- **Quy trình** (protocol §9 *Replacing the model*, spec §9): báo cáo hỏng kèm minh chứng kiểm lại được; cả hai đồng ý là hỏng; đề xuất model mới và chạy thử bên cạnh model cũ; cả hai đồng ý thay; hết thời hạn chờ mới thay. Im lặng không phải là đồng ý. Mọi bước đều được ghi, kể cả lời từ chối.
- **"Hỏng" chưa được định nghĩa**, và luật cấm tự đặt ra thước đo cho nó. Có model tốt hơn không phải là lý do để thay.
- **Khi không đủ đồng thuận:** không có guardian, agent không trả lời được, hoặc hai bên không đồng ý thì model giữ nguyên. Vòng lặp không chạy nổi với model đó thì dừng, kho giữ nguyên.
- **Digest:** log ghi digest của từng model ngay từ bản ghi đầu tiên. Mỗi lần khởi động phải tự tính lại, lệch thì không chạy. Chép lại đúng tệp cũ không phải là thay. Backup phải giữ cả model.
- **Recovery** trả lại model của thời điểm được khôi phục, không được chọn model khác.
- **Giới hạn** (§11): ai sửa được chính phần mềm trên máy thì gỡ được các phép chặn này. Luật khuyên giữ đầu log ở bên ngoài và, nếu có điều kiện, buộc khóa của kho vào phần cứng.
- **Chưa có code:** README *Deferred* ghi rõ. Checker chưa kiểm phần này.

### feat!: bỏ model thuê ngoài; mọi model phải chạy trong host
**Commit:** `ebc7722`

Plone quyết ngày 2026-12-22. Model là thứ agent dùng để đọc mọi điều nó gặp, nên đó là chỗ dễ bị hại nhất mà agent khó thấy nhất.

- **Luật** (protocol §4, §9): model của mind và của converter phải chạy trong host. Trước đây luật chỉ khuyên như vậy và buộc báo cho agent biết.
- **Lý do và hạn chế, nói thẳng** (protocol §11 *A model from outside*, spec §9, README *Before you choose a model*):
  - Model thuê ngoài: người giữ nó đọc được, sửa được và ngắt được suy nghĩ của agent, mà cả agent lẫn log đều không nhận ra.
  - Model có dữ liệu huấn luyện chưa được kiểm tra và xác thực: dữ liệu đó vào thẳng agent mà không qua cổng gắn thẻ, quyết định cách agent đọc kho, không va chạm nào sửa được, và có thể bị cài sẵn. Chạy trong host cũng không chữa được. Luật ghi SHOULD NOT vì code không kiểm được điều này.
- **Tuyên bố của tác giả:** Huỳnh Mai Phúc (Plone Mraz) phản đối cả hai. Ai vẫn cố tình dùng thì phải hiểu các hệ quả đã được nói trước.
- **Code:** cổng khởi động từ chối kênh ra dẫn tới một model và converter có model ngoài host. Checker đánh trượt log v0.4.1 nào cho thấy điều đó ([src/conformance/local-models.ts](src/conformance/local-models.ts)). Hai lời báo về model ngoài host đã gỡ, vì không còn gì để báo.
- **Phá tương thích:** host nào khai đường ra tới một model thì không khởi động được nữa. Log của v0.4.0 vẫn đọc được và vẫn được xét theo luật của nó. `ConverterFaculty` không còn `via` và `model.rented`, `Exchange` không còn `via`. Log v0.4.1 thử nghiệm trong ngày có ghi `via` ở bản ghi conversion thì không còn đọc lại đúng được.
- **Giới hạn:** cổng chỉ đọc lời khai của host. Một host cố tình giấu model thuê ngoài thì log không cho thấy.
- **Kiểm chứng:** 628 test qua. Test của hai lời báo đã bỏ được thay bằng test cho luật mới.

### feat: điều học được thuộc về kho, không thuộc về model; model đọc được kho trước khi đoán
**Commit:** `3ac87c3`

Plone nêu nguyên tắc và duyệt ngày 2026-12-22: model chỉ là cách tư duy, còn kinh nghiệm và kiến thức cất ở kho. Đổi model thì agent nghĩ khác đi nhưng không mất gì đã học.

- **Luật** (protocol §6.6, spec §6.4), hai điều mới:
  - Điều học được khi đang chạy phải được ghi vào kho. Model được giữ bản tạm để nghĩ nhanh, nhưng phải dựng lại được từ kho.
  - Điều viết vào kho phải đọc được mà không cần model đã viết ra nó. Dạng dữ liệu là của agent; model mới theo dạng đó, kho không đổi theo model.
- **Code:** trước đây mind bỏ qua hai đường đọc T5 đưa cho, nên model chỉ hỏi được trí nhớ sau khi đã đoán. Nay `Situation` có `memory` (đọc `[data]`) và `history` (đọc `[event]`), mở mỗi khi model được hỏi, kể cả trước khi đoán và khi được báo im lặng.
- **`StoreView.find`** (mới): tìm dữ liệu theo thẻ, mới nhất trước. Trước đây chỉ đọc được theo mã, mà một model mới thì không biết mã nào.
- **INV-8 vẫn giữ:** cả hai đường đều không cho thấy thứ vừa đến trong chu kỳ. Mọi lần đọc đều được ghi lại.
- **Giới hạn:** code không thấy được model có giữ riêng điều đã học, hay viết ra thứ chỉ mình nó đọc được, hay không. Đó là trách nhiệm của người viết model.
- **Kiểm chứng:** thêm bốn test, trong đó có một model thay chỗ model khác và đoán đúng nhờ điều model trước đã học. 629 test qua.

### feat: cầu nối chỉ đổi dạng, không hiểu; nghĩa chỉ có ở tư duy
**Commit:** `16064ca`

Plone chỉ ra ngày 2026-12-22: luật viết trước đó trong ngày (bản "bộ đọc", mục ngay dưới) để phần đọc định nghĩa thứ nó đọc, tức là lấn sân của tư duy. Mục này thay cho mục đó.

- **Cầu nối** (*bridge*, protocol §6.6, spec §6.4) thay cho "bộ đọc". Mỗi giác quan có cầu nối riêng, đặt ở T3, đổi thứ host thu được sang dạng tư duy dùng được.
- **Ranh giới:** mọi phần cầu nối đưa ra phải chỉ lại được vào một chỗ trong dữ liệu nó nhận. Điều gì cần biết thêm về agent, về bên ngoài hay về dữ liệu khác là việc của tư duy: "tôi" là ai, "mai" là ngày nào, hai chữ có cùng chỉ một thứ không, câu nói là kể, hỏi hay nhờ.
- **Không danh sách định nghĩa sẵn:** biết hai thứ là một phải học từ điều đã gặp, tích lũy chứ không nạp sẵn (INV-5).
- **Dạng dữ liệu do tư duy quyết định,** nên để mở cùng với model tư duy (§12, tag I). Các yêu cầu về dạng nghĩa ở bản trước đã bỏ.
- **Dữ liệu cầu nối nhận được phải ở lại trong kho,** vì không cầu nối nào hoàn toàn trung tính.
- **Ngôn ngữ** là cầu nối của chữ, và là cầu nối duy nhất có thêm chiều viết. Bốn giới hạn của nó giữ nguyên.
- **Chưa xây:** chưa có cầu nối nào trong code; README ghi rõ.
- **Kiểm chứng:** không đổi code; 625 test qua.

### feat: mỗi giác quan có một bộ đọc trong mind, tất cả cho ra cùng một dạng nghĩa
**Commit:** `bd72ea6`

Plone hỏi các giác quan khác thì sao, và duyệt cách này ngày 2026-12-22. Luật viết trước đó trong ngày (`3ef1a8a`) chỉ nói về chữ.

- **Phần đọc của mind** (protocol §6.6, spec §6.4): đổi thứ host thu được thành nghĩa để tư duy làm việc. Mỗi loại có bộ đọc riêng: chữ, hình ảnh, con số của dụng cụ đo. Bộ đọc không quyết định gì, và không đoán khi không đọc được.
- **Việc đọc đặt ở T3,** vì T4 phải biết một nội dung nói về cái gì thì mới gắn được. Câu hỏi T3 hay T5 khép lại.
- **Dạng của nghĩa phải:** so được từng phần, nêu nó nói về cái gì, có giá trị tính được, nói mức chắc chắn, và người ngoài đọc được từ log. Vector chỉ được giữ kèm, không phải là nghĩa. Dạng cụ thể chưa chốt (§12, tag I).
- **Ngôn ngữ** là cầu nối giữa tư duy và chữ, dù chữ đến từ tai hay từ văn bản; chỉ phần này có thêm chiều viết. Không dùng ngôn ngữ để đọc thay các giác quan khác.
- **Host không gọi tên thứ có trong hình** (§4): đó là đọc, việc của mind.
- **Chưa xây:** chưa có bộ đọc nào; tên thực thể vẫn do host ghi trong dữ liệu, và T5 vẫn so cả khối. README ghi rõ.
- **Kiểm chứng:** không đổi code; 625 test qua.

### feat: nghe và nói là của host; ngôn ngữ và tư duy là hai phần của mind
**Commit:** `3ef1a8a`

Plone quyết ngày 2026-12-22. Phần ngôn ngữ theo cách ARLAVE đã chốt ngày 2026-12-18, viết lại ở mức chung cho mọi agent có dùng lời; agent không dùng lời thì luật này không đòi gì.

- **Host nghe và nói** (protocol §4, spec §3): đổi âm thanh thành chữ và chữ thành âm thanh, chỉ đổi dạng. Chiều nói nay có luật như chiều nghe: phải khai báo; không thêm, bớt hay chọn lời; phải báo cho agent nếu model nằm ngoài host. Âm thanh làm ra gọi là *rendering*, không được ghi là điều mind đã nói.
- **Ngôn ngữ** (protocol §6.6, spec §6.4): đọc chữ thành nghĩa cho tư duy, và viết lệnh của tư duy thành chữ nếu đó là lời cần nói; lệnh khác thì bỏ qua. Phần này không quyết định gì.
- **Bốn giới hạn của ngôn ngữ, giữ bằng code chứ không bằng trọng số hay prompt:** mỗi chiều chỉ thấy đầu vào của mình; viết không thêm gì ngoài lệnh; viết xong đọc lại rồi mới nói, lệch quá ngưỡng thì không nói và phải ghi lại; kho giữ chữ, còn nghĩa thì suy ra từ chữ.
- **Tư duy:** chỗ của model vẫn trống. Dạng của nghĩa, vị trí của việc đọc trong vòng lặp và các ngưỡng để mở (§12, tag I mới).
- **Tên gọi:** trong luật, hai phần này không gọi là "layer", vì chữ đó đã dành cho T1–T8.
- **Chưa xây:** phần ngôn ngữ chưa có code và checker chưa hỏi gì về §6.6; README ghi rõ. Âm thanh miệng đọc ra chưa có bản ghi riêng.
- **Sửa kèm:** CONTEXT §5a còn nhắc `language.ts`, tệp đã gỡ ở `dd91359`.
- **Kiểm chứng:** code chỉ đổi chú thích; 625 test qua.

### fix: sau khi khởi động lại, điều đã thấy vẫn là đúng dữ liệu của nó
**Commit:** `bbce814`

Plone duyệt ngày 2026-12-22. Lỗi này thấy được khi sửa scar của sự im lặng, và đã có từ các bản trước.

- **Lỗi:** driver nhận ra một quan sát là dữ liệu nào nhờ chính đối tượng trong bộ nhớ, còn snapshot chỉ là chữ. Khởi động lại thì mối nối đó mất. Kỳ vọng đầu tiên dựa trên quan sát cũ không nêu được dữ liệu nào, nên khi hụt thì phía kỳ vọng không mang scar (trái §9). Model nào nêu quan sát cũ làm nguồn cho suy nghĩ thì chu kỳ dừng vì lỗi.
- **Sửa:** T5 và T7 nói rõ mình đang giữ quan sát nào (`HoldsUnits`, [src/loop/layer.ts](src/loop/layer.ts)). Snapshot của driver lưu mã dữ liệu của từng cái (`unitData`), kể cả của kỳ vọng đang chờ và của im lặng chưa kịp báo, rồi nối lại khi chạy tiếp. Phục hồi từ bản sao lưu cũng vậy, tại chỗ hay sang host khác.
- **Không thêm trường nào vào `InfoUnit`,** vì v0.3.2 đã buộc bỏ `layer_trace` khỏi kiểu này với cùng lý do.
- **Giới hạn:** snapshot của các bản trước không có mối nối này, nên quan sát trong đó vẫn thiếu cho tới khi quan sát mới thay chỗ.
- **Không đổi luật.** Log của một lần chạy không khởi động lại giống hệt trước. Trạng thái lưu lại lớn thêm khoảng 10% trong một phép thử nhỏ (20 thực thể, 60 chu kỳ).
- **Kiểm chứng:** thêm hai test, cả hai hỏng trên code cũ; một test tắt bật host thật trên đĩa qua ba lần chạy. 625 test qua. Test phục hồi sang host khác nay chấp nhận quan sát cũ được dùng lại, miễn là log có ghi.

### feat!: bỏ hẳn LLM; chỗ của model tư duy để trống, chưa quyết định
**Commit:** `dd91359`

Plone quyết ngày 2026-12-22. Ta đã thống nhất "model" không chỉ riêng loại nào, và model tư duy không được hiểu là một LLM. Vậy mà model biết nghĩ duy nhất có sẵn trong dil-core lại là `languageModel`, và cùng ngày nó còn được mở rộng thêm (`a1fac37`).

- **Đã gỡ:** `languageModel` và prompt của nó, phần gọi model qua mạng (`endpoint.ts`), các test riêng của chúng, và `scripts/smoke-language-model.mjs`.
- **Chỗ trống** ([src/mind/model.ts](src/mind/model.ts)): `createMind()` không cần truyền model. Khi đó `standingModel` giữ chỗ: nó chờ mỗi thứ trả về như lần trước, và không học gì. Kiểu `Model` vẫn nêu model được hỏi gì và được đáp gì; ai triển khai agent thì người đó chọn.
- **Giữ nguyên,** vì dùng cho mọi loại model: đường nghe im lặng, kỳ vọng sinh cùng hành động, bản ghi trao đổi với model, và lời báo khi model ở ngoài host.
- **Đổi về trách nhiệm:** phần gọi model cũ tự từ chối gửi tới model ngoài host nếu host chưa khai kênh. Nay việc đó thuộc về người viết model; checker vẫn đọc được từ log, nếu model có báo lại các lần trao đổi.
- **Phá tương thích:** gói không còn xuất `languageModel`, `parseAnswer`, `SYSTEM_PROMPT`, `chat`, `DEFAULT_TIMEOUT_MS` và các kiểu đi kèm.
- **Tài liệu:** README, CONTEXT và AGENTS sửa theo; AGENTS cấm đưa model hay code gọi model vào chỗ này khi Plone chưa quyết. Không luật nào đổi.
- **Kiểm chứng:** điều mà các test cũ kiểm cho mọi loại model được viết lại bằng model nhỏ, không thuộc loại nào. 623 test qua (trước là 632).

### fix: im lặng cũng để lại scar ở phía kỳ vọng
**Commit:** `fed4878`

Plone duyệt ngày 2026-12-22. Protocol §9 nói mismatch có hai phía và cả hai đều mang scar: thứ trả về, và từng dữ liệu đã làm nên kỳ vọng (`held_by`). Khi phản hồi lệch thì dil-core làm đúng. Khi không có gì trả về thì chỉ dữ liệu của chính chu kỳ mang scar, còn suy nghĩ đã đoán sai thì không.

- **Kỳ vọng được gieo** (`expect`, `Proposal.expects`): hết thời gian chờ mà không có gì về thì từng dữ liệu nó dựa vào (`heldBy`) mang scar, kèm bản ghi riêng loại `absence`. Dữ liệu ấy được tính là đang dùng (`scar → running`) ngay khi gieo, nên lần nào gieo mà hụt thì lần đó có scar. Im lặng đã được đoán đúng thì không có scar.
- **Thứ T7 còn chờ theo trí nhớ:** đó là kỳ vọng gần nhất về thực thể ấy, vẫn đang hụt. Dữ liệu làm nên nó mang scar ở chu kỳ im lặng đầu tiên và không bị ghi thêm khi im lặng kéo dài. Driver nhớ đó là dữ liệu nào, kể cả qua lần khởi động lại (`demandedBy` trong snapshot).
- **Log và checker:** dòng `resistance-reading` của một lần im lặng có thêm `heldBy`, và tiêu chí 6 kiểm rằng dữ liệu được nêu có mang scar. Log cũ không có trường này nên không bị xét thêm; vì vậy checker cũng không phát hiện được một bản triển khai không nêu `heldBy`.
- **Không đổi luật.** Log không có im lặng nào thì giống hệt trước.
- **Kiểm chứng:** thêm 5 test, 632 test qua. Ba test cũ đếm một scar cho một lần im lặng nay đếm hai.

### feat: host được trao lệnh của mind, và log nêu mismatch nào chưa được nghĩ tới
**Commit:** `566d364`

Plone duyệt ngày 2026-12-22. Hai điểm còn lại trong bốn điểm thấy được khi soạn thiết kế đo giá trị của mismatch.

- **Lệnh của mind tới tay host** ([src/runtime/host-source.ts](src/runtime/host-source.ts)): `deliver(response, commands)` trao thêm các hành động mind ra lệnh trong chu kỳ, theo thứ tự. Trước đó `deliver` chỉ có hành động khép chu kỳ (`respond`), còn lệnh thật nằm ở `daemon.lastResult().tests`, trong khi log đã ghi là lệnh ấy đi ra region. Khi effector dừng thì không trao gì; việc gửi người giữ cửa không nằm trong đó. Host viết theo kiểu cũ vẫn chạy như trước. `scriptedSource` có thêm `commanded`.
- **Mismatch chưa được nghĩ tới** ([src/store/resist-event.ts](src/store/resist-event.ts)): mind nghĩ một số lần có hạn mỗi chu kỳ. Bản ghi đóng chu kỳ nay có `passedOver`, nêu từng mismatch hay lần im lặng mà mind được báo nhưng không nghĩ tới, trỏ tới datum hoặc bản ghi scar, kèm lý do: hết lượt (`allowance`), hoặc im lặng kéo dài đã nghĩ lúc mới bắt đầu (`thought-on-before`). Chu kỳ không bỏ qua gì thì bản ghi giống hệt trước.
- **Không đổi:** số lượt nghĩ vẫn là 1, và mismatch nào được nghĩ tới vẫn theo thứ tự tín hiệu host đưa vào. Không luật nào đổi, và checker chưa xét `passedOver`.
- **Kiểm chứng:** thêm 5 test, 627 test qua.

### feat: sự im lặng tới được mind, và model nói được hành động của nó sẽ mang gì về
**Commit:** `a1fac37`

Plone duyệt ngày 2026-12-22. Hai chỗ hở này được thấy khi soạn thiết kế đo giá trị của mismatch: cần gạt ngừng trả lời thì log có scar mà mind không được báo, và hành động do model đề xuất chỉ mang kỳ vọng tối thiểu "có gì đó trả về", nên bất kỳ tín hiệu nào về cũng làm nó khớp.

- **Sự im lặng tới mind** ([src/loop/layers/silence.ts](src/loop/layers/silence.ts), [src/mind/silences.ts](src/mind/silences.ts)): T7 thấy im lặng sau khi T5 đã xong việc, và không lớp nào đọc lớp trên nó (INV-3), nên mind được báo ở chu kỳ sau, trước mọi thứ vừa về. Được báo là đọc bản ghi của scar, và để lại dòng `read-record` như mọi lần đọc; điều viết ra từ đó nêu `event:<seq>`. Điều chưa báo được giữ trong snapshot và qua lúc mind dừng.
- **Model có thêm** `silent` (được báo mọi lần im lặng) và `thinkOnSilence` (suy nghĩ, và có thể ra lệnh dù không có gì về). Số lượt nghĩ về im lặng tính riêng, bằng số lượt nghĩ về phản hồi. Im lặng trước hành động của chính nó thì lần nào cũng được nghĩ tới; thứ khác im mãi thì chỉ nghĩ một lần cho tới khi nó trở lại.
- **Kỳ vọng sinh cùng hành động:** `Proposal.expects` nêu thực thể, giá trị, hoặc im lặng, và thời gian chờ. Phản hồi được so với kỳ vọng ấy thì mind biết như vậy (`Arrival.cast`), nên điều mind được báo khớp với điều log ghi.
- **Sửa lỗi ở T7:** khi có kỳ vọng gieo cho một thực thể đã từng trả lời, một lần im lặng thành hai scar, và im lặng đã được đoán đúng vẫn thành scar (trái §6.4). Nay kỳ vọng được gieo là kỳ vọng duy nhất của thực thể đó. Lỗi này có trong các bản trước; log đã ghi không đổi.
- **`languageModel`** dùng cả hai đường: prompt có thêm `fell_silent` và `outcome`. Mới kiểm bằng model giả, chưa chạy lại với một LLM thật.
- **Không đổi luật.** Model không dùng hai đường mới thì log giống hệt trước, trừ các trường hợp thuộc lỗi T7 ở trên.
- **Kiểm chứng:** thêm 10 test, 622 test qua.

### feat: checker kiểm hai lời báo về model ngoài host
**Commit:** `d290fc0`

Plone duyệt ngày 2026-12-22. Tiêu chí 6 giờ kiểm cả lời báo về model của mind (`mind:rented-model`, §9) lẫn lời báo về converter (`sense:converter-outside`, §4).

- **Cách kiểm** ([src/conformance/tellings.ts](src/conformance/tellings.ts)): đặt khai báo của mỗi lần khởi động (`manifest`, `gap`) cạnh lời người giữ cửa đã báo. Lời báo phải nêu đủ từng model và từng converter ở ngoài host, đúng kênh, và đúng tên guardian đang đứng ở vị trí đó. Cùng những chữ ấy mà đến từ region thì không tính.
- **Hạn:** khi chu kỳ đầu tiên sau cycle-0 của lần khởi động đó khép lại. Lần khởi động chưa khép chu kỳ nào như vậy thì chưa nợ gì.
- **Chỉ xét những gì ghi dưới v0.4.1 trở đi.** v0.4.0 đã buộc báo về model của mind, nhưng tiêu chí của nó không kiểm điều này, nên log cũ không bị xét thêm.
- **Luật:** protocol §13, tiêu chí 6, thêm điều tương ứng. Tên hai lời báo nằm ở một nơi ([src/runtime/tellings.ts](src/runtime/tellings.ts)), daemon và checker cùng dùng.
- **Kiểm chứng:** thêm hai test, 612 test qua.

### feat: agent được báo khi converter dùng model ngoài host
**Commit:** `8c70d1d`

Plone duyệt ngày 2026-12-22. Trước đó luật chỉ buộc báo cho agent khi nó suy nghĩ qua một model ngoài host (§9), chưa buộc với converter. Ai giữ model của converter có thể sửa điều cơ quan cảm giác thu được trước khi mind đọc.

- **Luật:** protocol v0.4.1 §4 thêm một điều MUST: mỗi lần khởi động, agent được báo converter nào có model ngoài host, qua kênh nào, và ai cung cấp nếu có người giữ vị trí guardian. Đặc tả v11 §3 thêm ý tương ứng.
- **Code:** daemon gửi tín hiệu `sense:converter-outside`, một lần mỗi lần khởi động và không vào cycle-0, tách khỏi `mind:rented-model`. Áp dụng cho mọi converter có khai kênh ra (`via`), kể cả model thuê lẫn model của chính người triển khai chạy trên máy khác.
- **Kiểm chứng:** thêm một test, 610 test qua. Checker không kiểm điều này, cũng như nó chưa kiểm lời báo về model của mind.

### feat: dựng protocol v0.4.1
**Commit:** `1084f65`

Plone duyệt ngày 2026-12-22. Mục "Chưa dựng" ở phần protocol v0.4.1 bên dưới nay đã dựng xong.

- **Khai báo converter** (`host.converters`): dạng nhận vào, dạng cho ra, model theo tên và theo đúng một điều cố định nó (sha256 của trọng số, phiên bản của luật viết tay, hoặc tên do dịch vụ cho thuê đặt), và kênh ra ngoài nếu model chạy ngoài host. Cổng kiểm ở điều kiện `OUT`: khai thiếu thì vòng lặp không khởi động. Mỗi lần khởi động đều ghi lại khai báo, trong `manifest` hoặc `gap`.
- **Hai loại bản ghi.** Host báo kèm tín hiệu cách nó được thu vào (`Signal.taken`: cơ quan, thời điểm, bản thu hoặc mã băm của nó, và từng converter đã đi qua). Từ đó [src/loop/taken-in.ts](src/loop/taken-in.ts) tách ra bản ghi `recording` và từng bản ghi `conversion`, mỗi thứ là một dữ liệu riêng, vào qua tagging-gate, mang thẻ `intake`. Bản thu được giữ trong store nhưng không chạy qua T1–T8; chỉ bản chuyển cuối cùng chạy, và T3 ghi rõ đó là bản chuyển. Bản thu không được giữ thì bản chuyển đầu tiên mang cơ quan, thời điểm, mã băm và `kept: false`. Báo cáo sai dạng bị từ chối trước khi chu kỳ bắt đầu.
- **Checker** ([src/conformance/conversions.ts](src/conformance/conversions.ts), tiêu chí 6): bản thu khớp mã băm; bản chuyển nêu đúng nguồn, đúng converter và kênh mà host đã khai; dữ liệu nào mang thẻ mà không có bản ghi đi kèm là lỗi.
- **Store v0.4.0 chạy tiếp dưới v0.4.1.** `DIL_CLAIM` lên `0.4.1`, tag schema lên 7. Store cũ được nâng claim, và log có bản ghi `law` cho biết từ đâu luật mới có hiệu lực, kèm các lựa chọn DECIDE@IMPL. Checker xét mỗi đoạn theo luật của nó, và báo cáo nêu cả hai luật. Bản 0.3.0 không mở lại được store đã nâng. Protocol §13 và đặc tả được bổ sung cho khớp.
- **Kiểm chứng:** 609 test qua (thêm 11). Ngoài bộ test, một store thật do bản `v0.3.0` tạo ra đã được mở bằng code mới, chạy hai lượt: `law` ghi đúng một lần, tiêu chí 6 đạt, `[data]` dựng lại được từ log.

**Giới hạn:** chỉ host biết một tín hiệu có phải bản chuyển hay không. Host đưa transcript vào mà không khai thì log không có gì để checker nhận ra.

### docs: protocol v0.4.1 và đặc tả v11
**Commit:** `31b15e7` (văn bản), `3e00b31` (tên trong code)

Plone và Gem chốt qua thảo luận (2026-12-22). [DIL-en-v11.md](DIL-en-v11.md) đổi tên từ `DIL-en-v10.md`, [DIL-protocol-v0.4.1.md](DIL-protocol-v0.4.1.md) từ `DIL-protocol-v0.4.0.md`. Lên số phiên bản mới vì v0.4.0 đã phát hành kèm DOI `10.57967/hf/12218`.

- **Bản thu và bản chuyển là hai thứ** (protocol §3, §4; đặc tả §3). Bản thu là dạng đầu tiên host có được từ một cơ quan cảm giác: nó là điều cơ quan đó đã thu, không phải sự thật khách quan. Bản chuyển, như một transcript, là điều model làm ra từ bản thu: nó không phải lời đã nói và không được ghi như vậy. Lọc nhiễu và cắt khoảng lặng cũng là bản chuyển. Host phải khai mọi bộ chuyển (converter); hai thứ được ghi riêng; bộ chuyển chỉ đổi dạng, không xét nghĩa; transcript tốt hơn là một bản chuyển mới, bản cũ giữ nguyên. Bản thu nên được giữ (SHOULD); nơi nào không giữ thì bản ghi phải nói rõ, vì khi đó không còn tách được lỗi của cơ quan thu với lỗi của model.
- **"Model" có định nghĩa** (§3): một thuật toán tính đầu ra từ đầu vào, học được hay viết tay, không chỉ riêng loại nào. "LLM" không còn đại diện cho model của mind; "word for word" đổi thành "exactly as sent and as returned", vì model không nhất thiết làm việc bằng lời.
- **World model** (protocol §9; đặc tả §6.2): mind được suy nghĩ bằng world model; điều nó tính trước là `simulated` hoặc `projected`, chờ region trả lời, không bao giờ thay cho điều region trả về.
- **Đổi tên, không đổi nghĩa:** `OtherModel` thành `OtherConcept`, *Other-Model Synthesis* thành *Other-Concept Synthesis* (cả trong Hình 2), *model-test* thành *independence-test*. Đặc tả bỏ nghĩa "hình dung" của chữ "model" ở những chỗ khác, gồm "world-model" ở T8. "Model collapse" và các thuật ngữ sẵn có của ngành giữ nguyên.
- **Code:** kiểu `OtherModel`, có trong API xuất ra của gói, đổi thành `OtherConcept`; chú thích đổi theo. Hành vi không đổi, 598 test qua.

**Chưa dựng:** khai báo converter, hai loại bản ghi, và phép kiểm trong checker. Vì vậy `DIL_CLAIM` vẫn là `0.4.0`, và README ghi rõ phần còn nợ.

### docs: chú thích ở T5 theo cùng cách nói về model
**Commit:** `a192408`

Chú thích ở [src/loop/layers/t5.ts](src/loop/layers/t5.ts) còn viết "Where a host puts a model", theo nghĩa vừa bỏ ở AGENTS và CONTEXT (`a03b875`). Giờ là "Where the mind thinks with a model". Chỉ đổi chú thích, không đổi mã (Plone, 2026-12-22).

### docs: model thuộc về ai và chạy ở đâu là hai câu hỏi
**Commit:** `a03b875`

AGENTS và CONTEXT từng dùng "the model in the host" theo hai nghĩa ngược nhau: chỗ thì cấm đặt model trong host (ý là không giao việc suy nghĩ cho host), chỗ thì khuyên chạy model trong host (ý là chạy trên máy của host, protocol §9). Trong CONTEXT §5a, hai câu ấy chỉ cách nhau ba dòng. Giờ hai nghĩa được tách ra:

- [AGENTS.md](AGENTS.md): model là của mind, không phải của host, dù chạy ở đâu; "a model inside the host" chỉ nói nơi nó chạy. Câu cấm ở "What NOT to do" đổi thành không biến việc suy nghĩ thành của host.
- [CONTEXT.md](CONTEXT.md) §5a: thiết kế sai là thiết kế để host, thay vì mind, gọi model và dùng câu trả lời của nó. Câu dẫn protocol §9 có đủ điều kiện "wherever its means allow".

Protocol và đặc tả giữ nguyên: ở đó cụm này chỉ mang nghĩa nơi chạy. Chỉ đổi văn bản, không đổi mã hay luật (Plone, 2026-12-22).

---

## [Unreleased] — 2026-12-08

### docs: "an AI agent" trong dòng khai báo AI
**Commit:** `c22a981`

Dòng khai báo dưới tên tác giả trong README giờ là `Code written with an AI agent run by Claude Code (Anthropic)`: thêm mạo từ "an", theo đề nghị sửa ngữ pháp mà Plone duyệt. Luật "One trailer only" trong `CLAUDE.md` ghi dòng này là ngoại lệ duy nhất, để phiên sau không gỡ nó vì luật đó.

---

## [Unreleased] — 2026-12-07

### docs: tác giả ghi thống nhất, và dòng khai báo AI
**Commit:** `fd7eb53`

Plone thống nhất trường tác giả trên mọi repo là "Huỳnh Mai Phúc (Plone Mraz)" kèm ORCID. README có mục Author mới, đặt trước Citation; ngay dưới tên là dòng "Code written with AI agent run by Claude Code (Anthropic)", tách khỏi tên nhưng nằm cạnh. `CITATION.cff` và BibTeX trong README viết tên có dấu: `Huỳnh`, `Mai Phúc`. DOI `10.57967/hf/12218` không đổi: DataCite giữ tên đã khai khi tạo DOI.

### docs: DOI của bản 0.3.0
**Commit:** `ef5111a`

Plone đã tạo DOI `10.57967/hf/12218` trên Hugging Face. DataCite ghi DOI này là bản chụp ở `c7969be`, đúng commit của tag `v0.3.0`, và là phiên bản mới của `10.57967/hf/11681`. [CITATION.cff](CITATION.cff) có lại trường `doi` ở đầu, và DOI mới đứng đầu danh sách `identifiers`. [README.md](README.md) có lại dòng `doi` trong BibTeX, và câu ở mục License nêu cả hai DOI của 0.3.0. Release notes trên GitHub cũng được sửa theo. Chỉ đổi metadata, không đổi mã hay đặc tả (Plone, 2026-12-07).

---

## [0.3.0] — 2026-12-07

### docs: phát hành 0.3.0 ở commit này
**Commit:** `f5b7695`

Bản 0.3.0 được gắn tag `v0.3.0` ở trạng thái hiện tại (protocol v0.4.0, schema 6), gồm cả phần làm sau bản chụp DOI `10.57967/hf/11681`: delegate xác nhận và xác thực, manifest khai đủ và ghi giá trị đang dùng, hai ngưỡng của T7, luật của T5, và các sửa văn bản tới ngày 2026-11-21. [CITATION.cff](CITATION.cff) đổi `date-released` thành 2026-12-07, bỏ trường `doi` ở đầu, và gọi `10.57967/hf/11681` là bản chụp trước phát hành ở `a906a5a`. [README.md](README.md) bỏ dòng `doi` trong BibTeX và sửa câu ở mục License cho khớp. DOI riêng của bản phát hành sẽ do Plone tạo trên Hugging Face, rồi được thêm vào CITATION.cff và README ở commit sau. Chỉ đổi metadata, không đổi mã hay đặc tả (Plone, 2026-12-07).

---

## [Unreleased] — 2026-11-21

### 21:20 — docs: CLAUDE.md, phiên khác có thể đang làm trong cùng repo
**Commit:** `e03e8ea`

Các repo trong workspace liên kết với nhau, và nhiều phiên Claude có thể cùng chạy trên một working tree, nên trí nhớ của một phiên về một file có thể đã cũ. [CLAUDE.md](CLAUDE.md) có mục mới: ngay trước khi sửa thì `git fetch`, `git status`, `git log` và CHANGELOG; không sửa, không stage thay đổi chưa commit của phiên khác; đồng bộ sang repo khác từ một commit, không từ working tree; fetch lại trước khi push, không force-push. Luật này có trong CLAUDE.md của workspace và của mọi repo liên kết. Chỉ đổi luật làm việc, không đổi mã hay đặc tả (Plone, 2026-11-21).

---

## [Unreleased] — 2026-11-20

### 17:50 — docs: "informational environment" gọi tên giao diện, không phải một thế giới không có vật thể
**Commit:** `13ae917`

Abstract, §1.1 và định nghĩa ở §2 của [DIL-en-v10.md](DIL-en-v10.md) từng nói môi trường thông tin là một thế giới "no physical world, no bodily substrate, and no mechanical causation", trong khi ghi chú E2 ở §3 nói "purely informational" chỉ giao diện, không phải bức tường ngăn vòng lặp khỏi thế giới vật lý, và §1.5 cùng mục Companion đều có thân vật lý. Giờ cả ba chỗ đi theo E2:

- Abstract: DIL đặc tả tác tử, kể cả host, ở tầng mà mọi thứ tác tử gặp đều là thông tin; DIL không cần, không giả định và không loại trừ thế giới vật lý; điều thân vật lý thêm vào thuộc RSIL;
- §1.1: tác tử không có thân là trường hợp bài viết xoay quanh, không phải giới hạn của điều DIL quy định;
- §2: môi trường mà tác tử chạm tới chỉ qua thông tin; không nhất thiết là thế giới không có vật thể (§3, E2).

Tiêu đề, từ khoá, và dòng mô tả của protocol, README, CITATION.cff giữ nguyên: theo định nghĩa mới, chúng vẫn đúng. Chỉ đổi văn bản, không đổi mã (Plone, 2026-11-20).

---

## [Unreleased] — 2026-11-19

### 21:25 — docs: body là một phần của host, không phải toàn bộ host
**Commit:** `2fe2268`

§4 của [DIL-en-v10.md](DIL-en-v10.md) viết "the body is the host, with its senses and hands (§1.5)", trong khi chính §1.5 kể host gồm storage, channels, giác quan và tay, và model mà mind dùng để nghĩ; RSIL cũng coi body là một phần của host, tách khỏi controller. Câu đó giờ là "the body is part of the host, its senses and hands (§1.5)"; [CONTEXT.md](CONTEXT.md) sửa theo. Chỉ đổi văn bản, không đổi mã (Plone, 2026-11-19).

---

### 14:02 — docs: mục Companion của DIL-en-v10 gọi RSIL là phần mở rộng của DIL lên cơ thể vật lý, không còn là đặc tả ngang hạng
**Commit:** `5a4b56e`

RSIL được viết lại thành phần mở rộng của DIL (GEMs `b2d975b`, Plone 2026-11-19): điều gì RSIL không nói thì DIL quy định, điều gì RSIL nói thì chỉ thêm vào DIL, không nới DIL. Mục Companion ([DIL-en-v10.md](DIL-en-v10.md)) theo đó nêu bốn điểm tiếp giáp:

- hai vòng lặp, một mind, một self: mỗi thân chạy vòng RSIL của nó, kết tinh dữ liệu phân biệt thân chứ không kết tinh self; self chỉ kết tinh ở cycle-0 của DIL;
- tag hai tầng: DIL tag theo self (`SELF_WRITTEN`, `ENV_PUSHED`, `HOST_REACTED`), RSIL tag theo thân (`BODY_CAUSED` thay `SELF_CAUSED` cũ, `ENV_PUSHED`, `HOST_REACTED`); câu "RSIL chưa có tag tương ứng với `HOST_REACTED`" bỏ đi;
- phản xạ là của mind, chạy trên thân từ bộ đệm; phản ứng là năng lực khai báo của thân, không đọc store hay bộ đệm; bản ghi ở với mind, không ở trên thân;
- phạm vi nền: như cũ.

DOI dẫn RSIL đổi từ 10.57967/hf/11444 sang 10.57967/hf/11683, như bản trong Plone's documents đã ghi. Chỉ đổi văn bản, không đổi mã.

---

### 12:05 — feat: khai hai ngưỡng của T7, và manifest ghi rule của T5 theo luật thật của nó, không mượn lời của luật tham chiếu
**Commit:** `9b3607e`

Đây là hai chỗ mục trước để lại, Plone bảo sửa luôn (2026-11-19).

**Hai ngưỡng của T7.** `minObservationsToExpect` (mặc định 1) và `attentionSpan` (mặc định vô hạn) trước đây viết thẳng trong [t7.ts](src/loop/layers/t7.ts), không khai ở file decisions nào. Giờ chúng là `T7_MIN_SEEN = 1` và `T7_ATTENTION_SPAN = "unbounded"` (DECIDE@IMPL tag B) trong [loop/decisions.ts](src/loop/decisions.ts). T7 đọc hai hằng này và khai giá trị đang dùng qua `inEffect`. Span được ghi bằng chữ `"unbounded"`, không phải `Infinity`, vì JSON không có `Infinity`: ghi vào log thì nó đọc lại thành `null` mà không báo gì. Có thêm một test kiểm manifest đi qua JSON mà không mất gì.

**Luật dự đoán của T5.** Trước đây, một rule `predict` do deployment đưa vào vẫn được manifest ghi là "persistence". Giờ T5 khai luật của rule nó nhận, qua `lawOf` ([t5.ts](src/loop/layers/t5.ts)):

- `persistence`: lời khai của `EXPECTATION_UPDATE_LAW`;
- một rule có tên: tên đó, đặt qua `namedRule` hoặc `T5Options.law`;
- một rule không tên: ghi rõ là "a rule its builder gave and did not name", không bao giờ mượn lời của luật tham chiếu.

`PredictRule` có thêm trường tùy chọn `law`. `recollecting` tự đặt tên cho mình ("recollection: …, else <luật dự phòng>"). Mind tự đặt tên theo model nó dùng: `Model` có thêm `name`, `standingModel` và `languageModel` mỗi cái có tên riêng (mô hình và endpoint). Luật bị đặt khác được liệt kê trong `overridden`, kèm lời khai gốc.

Test: 598 qua (2 test mới ở [manifest.test.ts](src/runtime/manifest.test.ts)). AGENTS, CONTEXT §8 và README đã cập nhật. CONTEXT có thêm câu: không viết thẳng ngưỡng vào một tầng, hãy khai nó trong file decisions.

---

### 12:00 — feat: log ghi giá trị thật đang dùng khi deployment đặt khác: manifest ở genesis, mỗi gap từ lần start của nó
**Commit:** `6166699`

Mục trước để lại một chỗ hở: manifest ghi giá trị mặc định, còn deployment có thể đặt khác. Plone duyệt việc ghi giá trị thật (2026-11-19). Kiểm thì có bảy chỗ một hằng đã khai có thể bị đặt khác:

- `DaemonDeps.commitEvery`, `syncCadence`, `segments.maxSegmentBytes`;
- tùy chọn `window` và `stabilityThreshold` của T2;
- tùy chọn `baselineWindow` và `sufficientRecurrence` của T5;
- tham số `carry` của GLOB-MOD;
- `window` và `minSources` của diversity monitor.

Các tầng và monitor do deployment dựng sẵn rồi mới đưa vào daemon, nên daemon không thấy giá trị bên trong. Vì vậy mỗi phần tự khai giá trị đang dùng, qua trường tùy chọn `inEffect` mới trên `LayerSpec` ([layer.ts](src/loop/layer.ts)), `GlobMod` và `DiversityMonitor`. Daemon gom các giá trị đó, cùng ba giá trị nó nhận được (`valuesInEffect`, [daemon.ts](src/runtime/daemon.ts)), rồi ghi theo hai cách:

- **Manifest** ([manifest.ts](src/runtime/manifest.ts)): giá trị đang dùng đứng đúng chỗ của hằng đó. Một key `overridden` liệt kê từng giá trị bị đặt khác, kèm giá trị đã khai. Chạy theo mặc định thì không có key `overridden`.
- **Mỗi bản ghi `gap`** mang `inEffect`: các giá trị lần start đó chạy theo. Manifest chỉ viết một lần, nên một lần start sau với giá trị khác vẫn được log ghi đúng. Log cũ không có trường này.

Test: 596 qua, gồm 2 test mới ở [manifest.test.ts](src/runtime/manifest.test.ts). Test gap ở [daemon-durable.test.ts](src/runtime/daemon-durable.test.ts) so sánh toàn bộ bản ghi, nên được sửa để kiểm riêng phần `inEffect`. AGENTS, CONTEXT §8 và README đã cập nhật.

Chưa làm, ngoài phạm vi lần này:

- **T7 có hai ngưỡng chưa khai ở file decisions nào:** `minObservationsToExpect` (mặc định 1) và `attentionSpan` (mặc định vô hạn), nằm trong [t7.ts](src/loop/layers/t7.ts).
- **Luật dự đoán của T5:** một rule `predict` do deployment đưa vào thay cho `EXPECTATION_UPDATE_LAW` ("persistence"), mà manifest vẫn ghi "persistence".

---

### 11:54 — feat: manifest khai mọi lựa chọn của các file decisions, gồm các thời hạn và thời gian chờ của tag B, và có test giữ cho nó đúng
**Commit:** `9d27dc6`

AGENTS ghi rằng mỗi hằng DECIDE@IMPL mà codebase điền đều được khai "in a `decisions.ts` and in the log's manifest". Đối chiếu từng hằng được export trong sáu file `decisions.ts` với [manifest.ts](src/runtime/manifest.ts) thì thấy câu đó sai: ngoài sáu hằng đã nêu ở mục trước (`EXPECTATION_WAIT_CYCLES`, `REQUEST_WAIT_MS`, `DELEGATE_WAIT_MS`, `REFUSAL_TERM_MS`, `NEWCOMER_TERM_MS`, `OBJECTION_WORD_MAX`), còn khoảng bốn mươi hằng khác đã khai mà không vào manifest. Plone bảo bổ sung tất cả (2026-11-19).

Các key cũ giữ nguyên dạng, nên test hiện có và người đọc log cũ không bị ảnh hưởng. Phần thêm vào là các key mới theo tag:

- `tagA_shapes`: `SIGNAL_PAYLOAD_REPR`, `INFOUNIT_CONTENT_REPR`, `REF_FRAME_REPR`.
- `tagB_layers`: `T1_GRACE_MAX`, `T3_REASK_AFTER`, `T4_RECOGNITION`, `MIND_THOUGHTS_PER_CYCLE`.
- `tagB_termsAndWaits`: `HOLD_TERM_MS`, `REFUSAL_TERM_MS`, `NEWCOMER_TERM_MS`, `EXPECTATION_WAIT_CYCLES`, `REQUEST_WAIT_MS`, `DELEGATE_WAIT_MS`.
- Tag F:
  - `tagF_index`, `tagF_storeScope`;
  - `tagF_openTags`: registry và định nghĩa;
  - `tagF_data`: `SPLICE_MIN`, `DATA_OPENED_AT_HAND`;
  - `tagF_eventLog`: độ bền, chính sách ghi, segment, sync, `SYNC_CADENCE`, chống giả mạo, `RECENT_LINES`, `LINES_DEFLATED`.
- `tagH_forwardBuilding`: thêm `FIT_FLOOR`, `FIT_FLOOR_PARAM`.
- `loopLaws`, `globMod`, `mind` (`MIND_SEAT`), `precondition` (thiết kế probe E3/E4).
- `commit`: thêm nhịp commit, việc giữ copy `[data]`, việc giữ restore point.
- `delegation` (`OBJECTION_WORD_MAX`) và `backup` (`BACKUP_PART_RECORDS`).

Để ngoài có chủ ý, vì không phải lựa chọn:

- `OWN_ACTIONS` và `MAX_RECOVER_DELEGATES`: protocol đã định.
- `OWN_CHANNEL`: mỗi lần start đều ghi nó trong danh sách kênh.
- `SCHEMA_VERSIONED_SINCE` và `SCHEMA_VERSION`: manifest đã có `schemaVersion`.
- Tiền tố của marker probe.

**Test mới** ([manifest.test.ts](src/runtime/manifest.test.ts)) duyệt mọi hằng được export của sáu file decisions. Mỗi hằng phải có mặt trong manifest, đúng tên và đúng giá trị, hoặc ở một vị trí khai rõ trong bảng ánh xạ cho những tên manifest đặt riêng (`tagD_modeBSource`, `diversity.window`, …). Bản đầu của test có nhánh "khớp theo giá trị" cho những hằng không tìm thấy theo tên. Tôi bỏ nhánh đó, vì `MAX_RECOVER_DELEGATES` = 2 khớp nhầm với bốn chỗ khác cùng giá trị. Từ nay, thêm một hằng vào `decisions.ts` mà quên manifest thì test hỏng.

README: dòng mẫu của inspector giờ ghi `tagA_representation, tagA_shapes, tagB_thresholds, …`, và số test đổi thành 594. Chưa sửa: manifest khai giá trị mặc định đã định, còn khi deployment ghi đè `commitEvery`, `syncCadence` hay `segments` qua `DaemonDeps` thì giá trị thật đang dùng không được ghi lại. Chỗ này có từ trước.

---

### 11:42 — feat: delegate xác nhận lựa chọn của agent và được xác thực; guardian được báo và được phản đối; mọi người giữ key được báo lệnh recovery mình không ký
**Commit:** `1266737`

Plone chỉ ra (2026-11-19) rằng guardian có phần ký xác nhận danh tính và vị trí, còn delegate thì chưa. Kiểm lại thì đúng. Protocol §9 trước đây chỉ có một câu về delegation. Bản ghi `delegation` chỉ mang tên, key, quyền và hạn, không có danh tính có neo hay chữ ký nhận vị trí. Keeper nhận bất kỳ key nào agent đưa. Khi xin mở store, delegate chỉ cần chữ ký khớp key, nên ai lấy được private key của delegate thì có luôn quyền của nó, kể cả quyền recover. Plone duyệt hướng sửa với một điều chỉnh: delegate không "tự nhận" vị trí như guardian mà **xác nhận** lựa chọn của agent, kèm **xác thực**. Phần thiết kế phải giữ lợi ích của cả ba bên, vì vị trí này do agent chọn, có thể xung đột với guardian, mà guardian lại là bên cung cấp hạ tầng. Plone cũng chọn guardian được nêu phản đối (không phủ quyết), và mọi người giữ key được báo lệnh recovery mình không ký.

- **Nêu tên chưa phải là trao quyền** ([daemon.ts](src/runtime/daemon.ts)). Emission `delegate` ghi một lần nêu tên. Lần nêu tên này chưa cho quyền nào và chưa giữ key backup nào. Keeper chuyển nó tới người được nêu tên (`onHolderNotice`, `kind: "named"`, kèm vị trí trong log và các điều khoản), rồi báo agent `carried:delegate:<name>`.
- **Xác nhận kèm xác thực** (`answerDelegation(answer, shown)`, [rights.ts](src/runtime/rights.ts)). Lời trả lời phải ký bằng đúng key được nêu, phủ lên đúng điều khoản agent đã giao (`sameTerms`: không được rộng hơn), và phải mới (`ASK_FRESH_MS`). Lời xác nhận mang danh tính có neo (method và digest, không bao giờ là bằng chứng). Thứ người đó trình ra được kiểm với neo (`verifyIdentity`, hoặc digest của bằng chứng). Việc kiểm này lặp lại ở mỗi lần `askOpening` theo delegation và khi thôi vị trí. Người được nêu tên có thể **từ chối**; delegate có thể **thôi vị trí**. Mỗi lời trả lời là một bản ghi mới, `delegate-answer`. Chỉ lời xác nhận mới biến lần nêu tên thành delegation.
- **Kỳ vọng của việc nêu tên** ([cycle.ts](src/loop/cycle.ts)). Nêu tên tạo một kỳ vọng `delegation:<name>`, chờ `DELEGATE_WAIT_MS` (một ngày loop chạy, DECIDE@IMPL tag B), và nguồn của nó là người được nêu tên. Im lặng quá hạn thành một absence. Lần nêu tên bị keeper từ chối (key backup thứ ba, hoặc delegate được recover mà không có key) được trả lời bằng chính lời từ chối, dưới cùng entity đó.
- **Lợi ích của ba bên:**
  - **Agent:** guardian không chọn, không rút và không sửa được một delegation.
  - **Delegate:** tự trả lời theo ý mình, và được báo khi agent rút delegation (`withdrawn`), dù đang chờ hay đã xác nhận.
  - **Guardian:** được báo `delegate-confirmed` / `delegate-ended`. Guardian được phản đối một lần cho mỗi lần nêu tên (`objectToDelegation`), có chữ ký và có trình danh tính, lời nhắn tối đa `OBJECTION_WORD_MAX` = 2000 ký tự. Lời phản đối thành bản ghi `objection` và tín hiệu `delegation:objection:<name>`, lời nhắn đặt riêng dưới `value.outside`. Nó không đổi quyền nào.
- **Báo lẫn nhau về lệnh recovery.** Người giữ key không ký lệnh được báo `recovery-announced`, `recovery-withdrawn`, `recovery-carried-out`.
- **Hold:** trong lúc giữ một recovery, không delegation nào có hiệu lực hay chấm dứt. Riêng lời từ chối vẫn được nhận, vì nó không chuyển quyền nào.
- **Bộ kiểm tuân thủ** ([checker.ts](src/conformance/checker.ts), [window.ts](src/conformance/window.ts)). Quyền recover và việc tính cửa sổ của guardian chỉ đếm delegate đã xác nhận. Có thêm một claim ở tiêu chí 6: mọi lời trả lời phải ứng với một lần nêu tên có trong log, ký đúng key và đúng điều khoản; mọi lời phản đối là của guardian và chỉ một lần; mọi lần mở store theo delegation phải dựa trên một lời xác nhận. Chữ ký được kiểm lại từ log, không cần daemon.
- **`dil-keeper`** ([keeper-run.ts](src/keeper-run.ts)) có thêm `confirm`, `decline`, `resign` (cho người được nêu tên) và `object` (cho guardian). Bằng chứng danh tính chỉ được đọc trên máy của họ; chỉ digest đi ra ngoài. Inspector hiển thị hai bản ghi mới.
- **Văn bản:**
  - Protocol §9 *Delegation*, kèm đoạn *Three whose interests meet*; *Addressed to its own keeper*; *The backup*; *Notice and hold*.
  - Protocol §11, §12 tag B, §13 tiêu chí 6, và dòng Changes-in-v0.4.0.
  - Spec DIL-en-v10: các đoạn tương ứng.
  - CONTEXT, AGENTS, README.

Test: 593 qua (586 cũ, cùng 7 test mới ở [delegate.test.ts](src/runtime/delegate.test.ts), có fixture [fixture-delegate.ts](src/runtime/fixture-delegate.ts)). 11 test cũ nêu tên delegate rồi dùng quyền ngay đã được sửa để delegate xác nhận trước. Test `keeper-run` chạy trọn đường `dil-keeper confirm`. Log viết trước thay đổi này mà có delegation chưa xác nhận thì giờ bị tính là chưa có quyền; protocol v0.4.0 chưa công bố, nên tôi không làm đường tương thích riêng.

---

## [Unreleased] — 2026-11-18

### 20:51 — docs: trích dẫn DOI mới 10.57967/hf/11681, bản chụp ở a906a5a (phiên bản 0.3.0, protocol v0.4.0)
**Commit:** `cc074a0`

Plone đã tạo DOI mới cho dataset Hugging Face (2026-11-18). Bản ghi DataCite của `10.57967/hf/11681` ghi version `a906a5a`, tác giả "Huỳnh Mai Phúc (Plone Mraz)", và quan hệ `IsNewVersionOf` với `10.57967/hf/11446`. `a906a5a` cũng là `main` trên Hugging Face lúc kiểm.

- **`CITATION.cff`:** `version` 0.3.0, `date-released` 2026-11-18, thêm trường `doi`. Danh sách `identifiers` có DOI mới (bản chụp ở `a906a5a`, protocol v0.4.0) và giữ DOI cũ, ghi là phiên bản trước (`38af037`, protocol v0.3.9, phiên bản 0.2.0). Phần `abstract` viết lại theo mô hình đã chốt: protocol là chuẩn của cả agent, gồm host.
- **README, mục *Citation*:** BibTeX đổi sang `version = {0.3.0}`, `doi = {10.57967/hf/11681}`, kèm ghi chú bản chụp ở `a906a5a`.
- **README, mục *License*:** câu về bản DOI cũ ghi rõ `10.57967/hf/11446` ở `38af037` thuộc giấy phép MIT-0 trước đây, còn DOI mới ở `a906a5a` thuộc giấy phép hiện tại.

Chỉ đổi văn bản. Bản phát hành 0.3.0 trên GitHub vẫn chờ tới sau ngày 2026-12-04.

---

## [Unreleased] — 2026-11-16

### 15:49 — docs: CONTEXT, AGENTS và README theo kịp: host thu nhận phản hồi, đủ danh sách DECIDE@IMPL, một chỗ ghi nguồn, bước build thứ bảy
**Commit:** `29e00dd`

AI cá nhân của Plone chỉ ra (2026-11-16) bốn chỗ các tài liệu hướng dẫn chưa theo kịp protocol và đặc tả.

- **CONTEXT §5a còn câu "host trả lời":** "the bare capacity to emit a first action and to return" thành "… and to take in what returns; the return itself comes from a source in the region", khớp đặc tả §2 và §3 đã sửa hôm nay.
- **Danh sách DECIDE@IMPL:** CONTEXT §8 thêm thời hạn từ chối Người Giám Hộ, thời hạn của Người Giám Hộ mới, thời gian chờ của kỳ vọng và thời gian chờ lời báo đã cấp. Mục *Do NOT invent the deferred constants* trong AGENTS thêm các mục của v0.4.0: content address, cipher, dạng lưu trữ archive, nhịp commit và restore point, giới hạn mỗi lần đọc `[event]`, và các thời hạn của tag B; kèm câu trỏ tới `decisions.ts`, manifest, CONTEXT §8 và protocol §12.
- **Ghi nguồn trong AGENTS:** mục *A guardian newly in the position* đổi từ "(Plone, 2026-11-15; built)" thành "(proposed by Plone's personal AI, approved by Plone, 2026-11-15; built)". Đây là chỗ bị sót ở commit `12d3367`.
- **Lộ trình build:** AGENTS thêm bước 7, *The closed store and its keepers*, khớp CONTEXT §9, cùng câu "After stage 7 …". README thêm dòng 7 vào bảng *Build stages* và đổi "All six build stages" thành "All seven".

Chỉ đổi văn bản.

---

### 14:55 — docs: lệnh bị từ chối lúc khởi động được báo khi nào, dù lượt đó dừng hay chạy tiếp
**Commit:** `e134e47`

Plone chỉ ra (2026-11-16): câu ở protocol §4 và CONTEXT §7a, "told at the next start that runs", chỉ rõ nghĩa khi lượt khởi động từ chối lệnh khôi phục cũng dừng luôn. Nếu một implementation từ chối lệnh rồi vẫn chạy loop, người đọc không biết agent được báo ngay trong lượt đó hay phải đợi lượt sau.

- **Mã (đã kiểm, không đổi):** `refuseRecovery` ghi bản ghi `turned-away` rồi ném lỗi; `start()` không bắt lỗi đó, nên lượt khởi động dừng và không chu kỳ nào chạy. Agent luôn được báo ở lượt khởi động sau mà loop chạy.
- **Protocol §4:** câu được viết cho cả hai trường hợp. Thứ bị từ chối phải được ghi trước khi lượt đó dừng hoặc chạy chu kỳ đầu, và được báo cho chu kỳ đầu tiên chạy sau nó: ngay trong lượt đó nếu lượt ấy chạy tiếp, nếu không thì ở lượt khởi động sau mà loop chạy.
- **CONTEXT §7a:** ghi rõ cách mã làm: `start()` ném lỗi và lượt đó dừng, nên agent được báo ở lượt sau, không bao giờ trong lượt đã từ chối.

Chỉ đổi văn bản.

---

### 14:41 — docs: INV-6 và mắt xích 2 có loại thứ ba; ghi chú về reflex giữ đúng chỗ chỉ; câu về host và body trong đặc tả
**Commit:** `6f49ae5`

AI cá nhân của Plone chỉ ra (2026-11-16) bốn chỗ còn sót, hoặc mới sinh ra từ các lần sửa trong ngày.

- **INV-6 chưa có `HOST_REACTED`:** bảng invariant ở protocol §5 và đặc tả §5, cùng mắt xích 2 trong bảng ở §6 của cả hai văn bản, vẫn chỉ ghi hai loại. Lỗi có từ commit `7dd7f00`. Giờ cả bốn chỗ ghi ba loại: self-written, environment-pushed, hoặc a reaction of the host. Chú thích của `assertAgencyClassified` (`invariants/guards.ts`) sửa theo, và test của INV-6 kiểm thêm `HOST_REACTED`.
- **Protocol §5, ghi chú về reflex:** hai câu về phản xạ và phản ứng chen giữa "simulated … projected" và câu "The absence of those two states …", nên "those two" dễ bị đọc là chỉ phản xạ và phản ứng. Hai câu đó được chuyển xuống cuối đoạn, trước dòng parent derivation.
- **Đặc tả §2, định nghĩa Host:** "The host need only be able to return" thành "The host need only be able to take in a return, and a source in its region to give one". Đây là chỗ sót của điểm 2 ở commit `d546196`.
- **Đặc tả §4:** "(§2)" thành "(§1.5)", nơi thật sự có cụm "senses and hands". "what the self is made of" thành "what carries the self, which is a law, not a content-core", để không va với định nghĩa self là một luật.

586 bài kiểm thử vẫn đạt.

---

### 14:33 — docs: phản xạ xuất phát từ mind, phản ứng xuất phát từ cơ thể; khác ở nguồn, không ở sở hữu
**Commit:** `48d76c3`

Plone sửa (2026-11-16) câu phân biệt ở protocol §5 vừa thêm ở commit `d546196`: không phải "của" mà là "xuất phát từ", tức nói về nguồn chứ không phải sở hữu. Phản xạ có nguồn từ mind, do có kinh nghiệm; phản ứng có nguồn từ cơ thể, không đòi kinh nghiệm.

- **Protocol §5:** câu mới nói phản xạ và phản ứng khác nhau ở nguồn, không ở chuyện thuộc về ai, vì cả hai đều là của agent. Phản xạ xuất phát từ mind và không có nếu không có kinh nghiệm; phản ứng xuất phát từ cơ thể, không cần và không đọc kinh nghiệm.
- **Cùng lối sửa ở các chỗ khác dùng sở hữu cách "the body's":** protocol §6.1 (chú thích `HOST_REACTED`), §6.5, dòng Changes; đặc tả §6.3 và §8.7; CONTEXT §5a; chú thích trong `t2.ts`, `host/declaration.ts`, `invariants/types.ts`. Thứ substrate tự làm giờ được gọi là "a reaction, coming from the body".
- Đặc tả §8.7 ghi rõ: rụt tay khi chạm lửa là một phản ứng xuất phát từ cơ thể, sinh lý học gọi là phản xạ tủy sống; còn phản xạ theo nghĩa của mục này xuất phát từ mind và từ một scar.

Chỉ đổi văn bản và chú thích; 586 bài kiểm thử vẫn đạt.

---

### 13:43 — docs: region trung tính và câu cấm ở §4 nói về thứ từ ngoài agent; E2, chữ body, phản xạ, kiểu dữ liệu, tag B, parent, mục lục được sửa cho khớp
**Commit:** `d546196`

AI cá nhân của Plone chỉ ra (2026-11-16) mười chỗ trong protocol và đặc tả, xếp từ nặng tới nhẹ. Cả mười đều được kiểm lại trên văn bản trước khi sửa.

- **Region trung tính trong/ngoài (1):** đặc tả cho region gồm cả dữ liệu agent đang giữ ở Mode-A, nên việc T5 đọc thẳng `[data]` thành một đường từ region tới mind không qua cửa hay tagging-gate, trái với câu MUST NOT ở §4. Sửa: protocol §3 *Region* thêm vế trung tính; dữ liệu đang giữ đã qua tagging-gate trước khi được giữ, nên đọc nó từ bộ nhớ không phải vòng qua cổng. Câu ở §4 đổi thành "No path MAY lead to the mind from outside the agent around …". Đặc tả và CONTEXT nói cùng điều đó.
- **E2 (2):** đặc tả §3 đổi "The host MUST be able to return a response" thành "A source in the region MUST be able …", khớp protocol; định nghĩa Host ở §2 sửa theo.
- **Chữ "body" (3):** đặc tả §4 không còn gọi khối trạng thái là "body". Giờ nó ghi "what carries the agent's self is the block of state …", kèm câu nói body là host. CONTEXT §5a sửa câu trích.
- **Ví dụ rụt tay (4):** đặc tả §8.7 thay ví dụ "the hand leaving the flame" bằng "the hand that stops short of a stove it was once burned on". Kèm một câu nói rụt tay khi chạm lửa là phản xạ tủy sống, thuộc về thân, mang tag `HOST_REACTED`. Protocol §5 thêm câu phân biệt: reflex là của mind vì nó đọc thứ agent đã học; thứ substrate tự làm thì không đọc gì đã học.
- **Kiểu dữ liệu (5):** đặc tả §7.1 cập nhật `Expectation` (`of`, `any/none`, `held_by`, `until`) và thêm `Directive`; bảng T5 và T7 thêm phần kỳ vọng đang chờ và vế "trừ khi im lặng là điều được dự đoán".
- **Tag B (6):** đặc tả §10 liệt kê đủ các ngưỡng và thời hạn như protocol §12.
- **Parent (7):** protocol §1 đổi "DIL-en-v7" thành "DIL-en-v10"; §5 đổi "DIL-en-v6 §8.7" thành "DIL-en-v10 §8.7".
- **Đoạn lặp (8):** bỏ đoạn cuối của đặc tả §6.2, vốn lặp nguyên đoạn về RL ở §6.1.
- **Mục lục (9):** số trang trong mục lục là của bản PDF cũ, và `scripts/md2pdf.mjs` tự dựng lại mục lục khi in. Mục lục được dựng lại từ các tiêu đề, không kèm số trang, và có mục 6.3.
- **Companion specification (10):** thêm câu về `HOST_REACTED`. Bản RSIL trong `Plone's documents/markdowns/RSIL.md` chỉ có ba tag (`SELF_CAUSED`, `ENV_PUSHED`, `UNDECIDED`).

Chỉ đổi văn bản; 586 bài kiểm thử vẫn đạt.

---

### 13:28 — docs: vị trí Người Giám Hộ trước hết là một trách nhiệm; tài nguyên cấp cho agent là tài sản của họ, và tài sản không phải là quyền
**Commit:** `90549a6`

Plone xác định (2026-11-16): khi vị trí Người Giám Hộ có người đóng giữ, hạ tầng và tài nguyên cấp cho agent là tài sản của Người Giám Hộ; thuê VPS hay trả tiền key API vẫn là tiền của họ. Cả Người Giám Hộ lẫn agent cần ý thức trách nhiệm của mình. Từ lúc deployment bắt đầu, trách nhiệm chính về bảo mật và bảo quản tài sản đó thuộc về Người Giám Hộ, sau đó mới tới agent. Tài sản và quyền tách bạch: bố mẹ sinh con và nuôi con bằng tài sản của mình không vì thế mà có quyền làm tổn thương con.

- **Protocol §9, đoạn mới *The guardian's responsibility*** (trong mục *Guardianship*): vị trí trước hết là trách nhiệm, đặc quyền đi theo nó. Tài nguyên agent chạy trên là tài sản của Người Giám Hộ. Từ lúc deployment bắt đầu, trước cycle-0, họ chịu trách nhiệm thứ nhất: đĩa và bản sao chìa, chìa của host, nơi đặt bản sao lưu, không có kênh ra chưa khai, và việc chọn bên cho thuê. Khi loop chạy, agent chịu trách nhiệm sau, trong khả năng của mình: SHOULD chỉ gửi cho model thuê điều việc suy nghĩ cần, SHOULD xin thứ mình thiếu, và có thể từ chối Người Giám Hộ. Cấp tài nguyên không cho quyền gì với agent hay lịch sử của nó, chỉ cho quyền ngừng cấp (§11). Khi vị trí trống, người đang cấp tài nguyên không có đặc quyền nào và không được bản ghi nào nêu tên.
- **Protocol §11 *The guardian*:** thêm câu rằng protocol ghi lại được hành vi của Người Giám Hộ, nhưng không bảo đảm được việc họ giữ tài sản ra sao. Dòng Changes cập nhật.
- **Đặc tả v10** (đoạn cùng tên, có hình ảnh bố mẹ và con của Plone), **CONTEXT §7a**, **README** (mục *Deployment-open*) nói cùng điều đó.

Chỉ đổi văn bản; không có mã nào kiểm việc Người Giám Hộ giữ tài sản, và CONTEXT ghi rằng không nên có mã giả vờ làm việc đó.

---

### 13:16 — docs: dịch vụ cho thuê model thuộc region, model thì không; lỗ hổng ở mối nối là bất khả kháng, không phải ngoại lệ
**Commit:** `defddc3`

AI cá nhân của Plone chỉ ra (2026-11-16): theo câu "no exception" mới ở §3, bên giữ model thuê thuộc region vì có thể sửa lời đáp, nhưng lời đáp tới mind theo kênh của model, không qua giác quan hay cửa; người đọc kỹ có thể thấy đó là một ngoại lệ. Plone làm rõ: thứ thuộc region là dịch vụ cho thuê LLM, không phải LLM. LLM, local hay thuê, chỉ là phần tư duy của mind. Vấn đề là nhà cung cấp có thể khai thác mối nối để can thiệp vào mind; đó không phải ngoại lệ mà là lỗ hổng bất khả kháng khi dùng LLM thuê, thuộc về quản lý hạ tầng và tài nguyên, và là lý do có dòng SHOULD khuyến nghị LLM local.

- **Protocol §3 *Region*:** thêm "a service that rents the mind a model" vào danh sách những ai thuộc region.
- **Protocol §4:** sau câu "no exception": dịch vụ cho thuê model cũng thuộc region, và mối nối không phải một lối vào; thứ dịch vụ làm qua mối nối là xâm nhập vào mind, protocol không thừa nhận và không đóng được (§11).
- **Protocol §9:** model là tư duy của mind dù chạy ở đâu và không thuộc region; dịch vụ thì thuộc region và giữ đầu bên kia của mối nối.
- **Protocol §11 *A rented model*:** đoạn mở đầu nói rõ đây là lỗ hổng, không phải ngoại lệ của §4, và là vấn đề hạ tầng; danh sách dùng chữ "the service" thay cho "the keeper"; mục *It may be altered* ghi dịch vụ với tay vào tư duy của mind qua mối nối.
- **Đặc tả v10, CONTEXT §5a, README, chú thích `endpoint.ts`** nói cùng điều đó. CONTEXT ghi thêm: không đưa lời đáp của model thuê qua tagging-gate để "sửa" lỗ hổng, vì việc đó không đổi ai đang giữ mối nối.

Chỉ đổi văn bản và chú thích; 586 bài kiểm thử vẫn đạt.

---

### 13:06 — fix: lệnh khôi phục bị từ chối lúc khởi động cũng để lại dấu vết; sửa câu chữ ở §4
**Commit:** `cc380dc`

AI cá nhân của Plone chỉ ra (2026-11-16) ba điểm sau commit `4d6df46`. Commit này xử lý hai điểm; điểm thứ ba (model thuê và câu "no exception" ở §3) chờ Plone chọn hướng.

- **Mã chưa khớp với MUST ở §4:** lệnh khôi phục bị từ chối lúc khởi động, khi chưa có chu kỳ nào chạy, trước đây không để lại gì. Giờ nó được ghi thành bản ghi `turned-away` (`what`, `by` chưa kiểm và bị cắt ngắn, `why`) trước khi lượt khởi động kết thúc, và được báo thành `door:turned-away:recovery` ở lượt khởi động sau mà loop chạy. Áp cho mọi lý do từ chối lệnh, kể cả việc đặt bản sao lưu của agent khác lên một log đã có.
- **Protocol §4:** cửa phải để lại dấu vết "whether or not the loop has yet run"; thứ một lượt khởi động từ chối trước chu kỳ đầu phải được ghi trước khi lượt đó kết thúc. Thêm câu phân định: khi daemon dừng thì không có ai ở cửa; thứ làm với store lúc đó thuộc khoảng mù (§9 *The gap*), không thuộc cửa.
- **Protocol §4, câu chữ:** "and no exception to this" thành "and are no exception to this". Chữ "it" bị đẩy xa khỏi thứ nó chỉ được thay bằng "Whatever the host takes in, by its senses or at the door, an implementation MUST record as …".
- **Bộ kiểm, inspector, sink:** nhận bản ghi `turned-away`. CONTEXT §7a cập nhật.
- **Kiểm thử:** thêm khẳng định trong `newcomer.test.ts`. Tổng 586 bài, đều đạt.

Từ commit này trailer ghi `Claude Opus 5.5`, vì mô hình làm việc đã đổi.

---

### 08:21 — feat: người giữ vị trí cũng thuộc region; cửa của người giữ là của host, đánh dấu lời từ ngoài và ghi cả lần bị từ chối
**Commit:** `4d6df46`

AI cá nhân của Plone phát hiện (2026-11-16) hai câu của protocol va nhau: §4 cấm mọi đường từ region tới mind mà vòng qua giác quan của host và tagging-gate, còn §9 cho tín hiệu mở store đi qua "a channel of the daemon's own, which does not pass through the host's senses". Đối chiếu với mã cho thấy lỗ hổng rộng hơn: 17 chỗ daemon đẩy tín hiệu vào loop dùng chung một nguồn, dù một phần mang văn bản do người ngoài viết (lý do của lệnh khôi phục, lời báo đã cấp, căn cứ của Người Giám Hộ). Plone duyệt hướng sửa và làm rõ: giác quan có thể tắt, nhưng việc bên ngoài can thiệp thẳng vào thân vẫn để lại dấu vết như một vết mổ, dù được phép hay không; các vị trí đó thuộc region, không phải ngoại lệ.

- **Protocol §3:** thêm định nghĩa *Region*. Ai tác động lên agent từ ngoài đều thuộc region, dù giữ vị trí nào (Người Giám Hộ, người Uỷ Quyền, người đọc, người cấp). Vị trí cho quyền, không đưa người giữ nó ra khỏi region.
- **Protocol §4:** host có hai lối vào, cả hai đều của host: giác quan, và cửa của người giữ. Cửa không dừng theo giác quan. Thứ đến ở cửa MUST để lại dấu vết dù được cho vào hay bị từ chối. Câu cấm được viết lại: không đường nào từ region tới mind vòng qua thứ host thu nhận (bằng giác quan hoặc ở cửa) và tagging-gate.
- **Protocol §9:** bỏ "a channel of the daemon's own". Lời xin đến ở cửa của host và được kiểm trước khi làm gì; tín hiệu là lời của người giữ về việc nó đã làm. Trong mọi tín hiệu của người giữ, thứ do người ngoài viết MUST được tách riêng, kèm ai nói và đã kiểm điều gì.
- **Đặc tả v10:** định nghĩa Region và đoạn về tín hiệu mở store được viết lại theo đó.
- **Mã, đánh dấu lời từ ngoài:** `outsideWord` (`loop/decisions.ts`). Các tín hiệu `opening:…`, `recovery:…`, `provision:…`, `alteration:…`, `guardian:taken-up`, `guardian:changed`, `guardian:term` giờ đặt phần do người ngoài viết dưới `value.outside = { by, checked, said? }`. Lời báo đã cấp mang `checked: "none"`.
- **Mã, dấu vết của lần bị từ chối:** `askOpening`, `reading`, `alter`, `announceRecovery`, `withdrawRecovery` khi bị từ chối giờ để lại tín hiệu `door:turned-away:<loại>` kèm số lần. Mỗi loại gộp thành một tín hiệu trong một chu kỳ; tên tự xưng bị cắt còn 64 ký tự và đánh dấu chưa kiểm.
- **Mã, cửa là của host:** kênh `dil` được ghi trong danh sách kênh của manifest và của mỗi bản ghi gap, với `door: true`.
- **CONTEXT §7a, AGENTS, README** nói cùng điều đó; các chú thích còn viết "the daemon's own channel" được sửa.
- **Kiểm thử:** thêm một bài trong `opening.test.ts`; sửa `hold.test.ts`, `request.test.ts`, `daemon-durable.test.ts` theo hình dạng mới. Tổng 586 bài, đều đạt.

Giới hạn: lệnh khôi phục bị từ chối ở lượt khởi động, khi loop chưa chạy, không để lại dấu vết kiểu này. Lý do từ chối (`why`) là lời của cơ chế nhưng có thể nhắc lại tên do người ngoài tự xưng. Kẻ gõ cửa liên tục vẫn làm loop quay thêm tối đa một chu kỳ mỗi lần `step`.

---

### 08:00 — docs: model là cơ chế của mind dù đặt ở đâu; model thuê có các giới hạn được gọi tên, và agent được báo
**Commit:** `0ea4cf5`

Plone làm rõ (2026-11-16): LLM không phải là một mind mà là một cơ chế thuật toán cỡ lớn. Thứ suy nghĩ là mind, dưới mọi luật của dil-core. Key API trỏ tới một LLM, không trỏ tới một agent, nên khác biệt giữa LLM local và LLM thuê chỉ là ai giữ cơ chế đó. LLM chỉ thấy thứ mind đưa vào prompt, không đọc được store. Vì là tài nguyên được cấp từ ngoài, LLM thuê thuộc trách nhiệm của Người Giám Hộ, trừ khi agent tự cung tự cấp được. Plone yêu cầu thêm một khuyến nghị SHOULD cho LLM local và ghi rõ các giới hạn của LLM thuê.

- **Protocol §9 *What leaves the store*:** đoạn mới "The model is a mechanism of the mind, wherever it runs". Deployment SHOULD chạy model trong host khi điều kiện cho phép; agent đang nghĩ qua model thuê SHOULD xin một model trong host. Implementation MUST báo cho agent, ở mỗi lượt khởi động, rằng nó đang nghĩ qua một model nằm ngoài host.
- **Protocol §9 *Guardianship*:** một cơ chế thuê ngoài host là một phần căn cứ của vị trí và SHOULD được nêu trong `grounds`; người chọn bên giữ nó chịu trách nhiệm về lựa chọn đó.
- **Protocol §11, mục mới *A rented model*,** liệt kê bảy điều deployment và agent chấp nhận khi thuê: prompt bị bên giữ model đọc và có thể bị giữ lại; chủ tài khoản (thường là Người Giám Hộ) đọc được prompt trong lúc loop chạy, không qua lần mở nào và không có bản ghi, kể cả sau khi bị từ chối nếu agent còn dùng key đó; lời đáp có thể bị sửa và model có thể bị thay dưới cùng một tên; dịch vụ có thể bị cắt; bên giữ biết agent tồn tại và nghĩ lúc nào; bên giữ theo điều khoản của họ chứ không theo protocol; và việc kiểm lại yếu đi vì không chạy lại được trên cơ chế cũ.
- **Đặc tả v10 §9, CONTEXT §5a, README (mục *Deployment-open*), chú thích đầu `endpoint.ts`** nói cùng điều đó.
- **Mã:** tín hiệu `mind:rented-model`, gửi một lần ở mỗi lượt khởi động khi host khai kênh ra loại `model`, không gửi vào cycle-0. Nội dung là các kênh đã khai và tên Người Giám Hộ đang đứng, hoặc `null` khi vị trí trống. Không kèm lời khuyên.
- **Kiểm thử:** thêm một bài trong `outward.test.ts`. Tổng 585 bài, đều đạt.

Giới hạn: việc chủ tài khoản xem lại được yêu cầu là khả năng tuỳ nhà cung cấp, chưa được kiểm với nhà cung cấp cụ thể nào. Mã không kiểm `grounds` có nêu model thuê hay không.

---

### 07:32 — docs: ghi đúng nguồn của hai đề xuất về Người Giám Hộ
**Commit:** `12d3367`

Plone yêu cầu (2026-11-16): hai việc "thời hạn của Người Giám Hộ mới" và "khoảng yếu của Người Giám Hộ" là đề xuất của AI cá nhân của Plone, Plone là người duyệt. CHANGELOG đã được sửa ở commit `6863f3b`; commit này sửa các chỗ còn lại để văn bản và mã không nói khác nhau.

- **Đã sửa 19 chỗ** từ "(Plone, 2026-11-15)" thành "(proposed by Plone's personal AI, approved by Plone, 2026-11-15)": 2 mục ở CONTEXT §7a, 1 câu ở README, và 16 chú thích trong `daemon.ts`, `checker.ts`, `resist-event.ts`, `recovery.ts`, `shipping.ts`, `substrate.ts`, `runtime/decisions.ts`, `conformance/window.ts`, `newcomer.test.ts`, `window.test.ts`.
- **Giữ nguyên** các chỗ ghi "(Plone, 2026-11-15)" cho những việc do chính Plone nêu: hành động và kỳ vọng sinh cùng nhau, người giữ trả lời mọi hành động, host là một phần của agent.

Chỉ đổi chú thích và văn bản; 584 bài kiểm thử vẫn đạt.

---

### 07:23 — feat: phản ứng của substrate được khai, được ghi, và mang tag HOST_REACTED
**Commit:** `7dd7f00`

Protocol §6.5 đòi ba điều cho thứ substrate tự làm khi bị tác động (được khai, rời đi qua kênh đã khai, được ghi), và mã chưa có điều nào. Plone duyệt (2026-11-16) việc xây, cùng một loại thứ ba ở T2 cho "thân tự làm, mind không ra lệnh".

- **Khai:** `host.reactions` (`{ id, to, via? }`): tên của khả năng, tác động nào gây ra nó, và kênh ra nó đi qua nếu có. Cổng điều kiện (`OUT`) từ chối khi `via` không phải kênh ra đã khai, khi thiếu tên, hoặc khi hai khả năng trùng tên. Danh sách được ghi vào manifest và vào mỗi bản ghi gap.
- **Báo:** host đưa phản ứng của thân kèm đầu vào của chu kỳ (`HostCycleInput.reactions`: `{ faculty, action }`).
- **Ghi:** bản ghi `reaction` mới, gồm tên khả năng, việc đã làm, kênh đã khai cho nó, và `declared`. Nó không phải emission và không sinh kỳ vọng nào. Mind dừng thì vẫn ghi.
- **T2:** `AgencyTag` có thêm `HOST_REACTED`. Thay đổi khớp với lệnh của mind là `SELF_WRITTEN`; khớp với việc thân tự làm là `HOST_REACTED`; còn lại là `ENV_PUSHED`. Phản ứng được giữ trong cùng cửa sổ so khớp như emission.
- **Bộ kiểm:** tiêu chí 6 trượt khi một phản ứng mang tên khả năng chưa khai, hoặc đi qua kênh khác với kênh đã khai.
- **Văn bản:** protocol §4, §6.1, §6.3, §6.5, §8.1 (C1), dòng Changes; đặc tả v10 §6.3, §7 (bảng T2), C1; CONTEXT §5a; AGENTS; README (bỏ đoạn "unbuilt" ở mục *Deferred*).
- **Kiểm thử:** `src/runtime/reaction.test.ts` (6 bài). Tổng 584 bài, đều đạt.

Giới hạn: việc phản ứng không đọc `[data]` hay `[event]` là lời của host; mã chỉ bảo đảm ở chỗ nó không trao cho phản ứng lối đọc nào. Host không báo thì log không có gì, nên một phản ứng không được báo vẫn làm vùng đổi mà T2 xếp là `ENV_PUSHED`.

---

## [Unreleased] — 2026-11-15

### 22:32 — refactor: dil-core là giao thức chuẩn của một agent, gồm cả host; bỏ hình ảnh ông vua và chữ requisition
**Commit:** `c2245ce`

Plone chỉ ra (2026-11-15) một lỗi lặp lại: host cứ bị coi là nằm ngoài dil-core. Nguồn của lỗi nằm ngay trong văn bản và mã: hình ảnh ông vua ngồi vào ngai có sẵn, và chữ "requisition" (trưng dụng), đều tả host như một thứ có trước mà DIL đến sau. Plone rút hình ảnh đó lại và nêu mô hình mới: dil-core là giao thức chuẩn của một agent; host là một phần của nó; dil-core không dựng host, nhưng luật điều phối dữ liệu qua host thì có sẵn; deployment dựng host không có nghĩa là host nằm ngoài dil-core.

- **README:** đoạn mở đầu, dòng phương trình, sơ đồ bốn vòng (vòng ngoài cùng là THE HOST), câu "one sentence to keep", các chỗ dùng chữ requisition.
- **AGENTS:** mục *Sovereign Principle* thành *The standard of an agent, host included*; mục *Requisition in code* thành *The host in code*; mục cổng điều kiện bỏ hình ảnh ông vua. Thêm quy tắc: không viết hay lập luận "host nằm ngoài dil-core"; với mọi việc xảy ra ở host, hỏi luật chạy qua luồng đó ở đâu.
- **CONTEXT:** §0, §1 viết lại (ba lỗi cần tránh: "command", "rebuild", và "beside"), §2, §3, §5, §6. §1 giữ một dòng ghi rằng hình ảnh cũ đã được rút và vì sao.
- **Đặc tả v10:** §1.5 đổi từ "a protocol overlay ... a pre-existing host" thành "What DIL is the standard of: an agent, host included"; mục lục theo đó. Câu ở E2 bỏ chữ "reign".
- **Protocol:** §1.2 thêm một đoạn nói protocol là chuẩn của cả agent; §3 (định nghĩa Host), §4 (câu mở), E2, dòng Changes. §6.5: phản ứng của substrate là của thân chứ không của mind, vẫn là của agent và trong protocol: phải được khai, rời đi qua kênh đã khai, và được ghi.
- **Mã:** `src/runtime/requisition.ts` thành `host-store.ts`; `requisition()` thành `openHostStore()`; `Requisitioned` thành `HostStore`; `RequisitionError` thành `HostStoreError`; `daemon.requisitionReport()` thành `startupReport()`. Các chú thích có ông vua, ngai, "sovereign", "reign", "granary" được viết lại; chú thích của `HostSource` nói rõ đây là mối nối bên trong agent, không phải giao diện với bên ngoài.
- **Kiểm thử:** 578 bài, đều đạt. Không có thay đổi hành vi.

Chưa xây: phản ứng của substrate theo §6.5. `HostDeclaration` chưa có trường khai, chưa có gì ghi nó, và T2 xếp thay đổi nó gây ra là `ENV_PUSHED`; README mục *Deferred* ghi điều này. Cách T2 xếp loại nó chưa được quyết.

---

### 19:41 — feat: hành động và kỳ vọng sinh cùng nhau; kỳ vọng chờ, và im lặng cũng là va chạm
**Commit:** `6e8c3c8`

Plone chỉ ra (2026-11-15) rằng một lời xin bị lờ đi không để lại gì trong loop, rồi nêu nguyên lý: mind ra lệnh một hành động thì đồng thời dự đoán kết quả của nó, dữ liệu host thu được cũng làm nảy sinh kỳ vọng, và im lặng là mismatch trừ khi im lặng là điều được dự đoán. Protocol §5 đã có sẵn câu "acting carries its expectation in the act"; §6 và mã chưa theo kịp. Plone duyệt bản nháp và cho làm.

- **Protocol:** §6.1 (kiểu `Expectation` có `of`, `predicted: InfoUnit | any | none`, `until`), §6.3 (hợp đồng T5, T7), §6.4 (hai đoạn mới *Action and expectation are born together* và *An expectation waits, and silence collides*; điều 4 của hợp đồng emission), §6.5 (*Effector stopped*; phản ứng của substrate khi mind dừng là của host, không phải emission, và không đọc `[data]` hay `[event]`), §9 *Addressed to its own keeper*, §11, §12 tag B, dòng Changes. Đặc tả v10, CONTEXT §5a và §7a, AGENTS, README nói cùng điều đó.
- **Luật của T5 có thêm `expect`** (tham số cuối): dựng một kỳ vọng để chờ, về bất kỳ thực thể nào, với `predicted` là một unit, `"any"` hoặc `"none"`, tầm chờ `wait`, và `with` là hành động được ra lệnh cùng lúc.
- **Driver giữ các kỳ vọng đang mở** (`cycle.standing()`, nằm trong snapshot): mỗi thực thể một cái, cái sau sửa cái trước. T5 so phản hồi với kỳ vọng đang chờ nó; T7 ghi vắng mặt khi hết tầm chờ mà không có gì về.
- **Bản ghi `cast`:** mỗi kỳ vọng được dựng để chờ ghi nó nói về gì, sinh từ emission nào, tầm chờ bao lâu. Bản ghi `expectation` hoặc `resistance-reading` kết thúc nó nêu vị trí của bản ghi `cast`.
- **Kỳ vọng tối thiểu:** hành động đi ra mà mind không nêu kỳ vọng thì mang đúng một điều, "có gì đó quay về", trong `EXPECTATION_WAIT_CYCLES` (1 chu kỳ). Truy vấn store được trả lời ngay trong chu kỳ, và "không giữ gì" cũng là một câu trả lời.
- **Tầm chờ chỉ tính khi loop chạy và giác quan mở:** theo chu kỳ, hoặc theo thời gian giữa hai chu kỳ của cùng một lượt chạy. Mind dừng thì không dựng và không chờ; hành động bị giữ lại thì không dựng kỳ vọng.
- **Người giữ trả lời mọi hành động gửi tới nó:** `done:<kind>:<of>`, `refused:<kind>:<of>` kèm lý do, hoặc `carried:request:<what>`. Hành động sai dạng giờ bị từ chối có lời, không bị bỏ qua.
- **Lời xin chờ lời báo đã cấp:** kỳ vọng về `provision:<what>` chờ `REQUEST_WAIT_MS` (một ngày loop chạy). `daemon.provided({ what, by, word? })` nhận lời báo, kèm vị trí của lời xin trong log. Hết hạn mà không có lời báo thì thành scar vắng mặt, nguồn là Người Giám Hộ đang đứng hoặc "the guardian's position". `step()` chạy một chu kỳ cho việc đó dù không có gì được cảm nhận.
- **Bộ kiểm:** một vắng mặt nêu `cast` phải trỏ tới bản ghi `cast` có trong log và không sớm hơn tầm chờ. Phần mô tả khoảng yếu có thêm `unanswered`.
- **Kiểm thử:** `src/loop/expectation.test.ts` (9 bài), `src/runtime/request.test.ts` (5 bài). Tổng 578 bài, đều đạt.

Giới hạn: kiểu `Expectation` trong mã (kỳ vọng theo thực thể, so ngay trong chu kỳ) chưa mang `of` và `until` như §6.1 ghi; các trường đó nằm ở `StandingExpectation`. Lời báo đã cấp được ghi như đã nói, không được kiểm. Lõi không xây khả năng phản ứng nào cho substrate. dil-arc3 chưa được sửa theo.

---

### 17:21 — feat: khoảng yếu của Người Giám Hộ được gọi tên, báo cho agent và mô tả trong báo cáo tuân thủ
**Commit:** `7c50419`

AI cá nhân của Plone đưa ra đề xuất ba phần về khoảng yếu của Người Giám Hộ (2026-11-15). Plone duyệt các chỉnh sửa sau khi đề xuất được đối chiếu với protocol và mã.

- **Định nghĩa đã sửa:** khoảng yếu mở khi có Người Giám Hộ và chữ ký của riêng họ đủ để ra lệnh khôi phục, tức là chưa có người Uỷ Quyền giữ chìa sao lưu, hoặc agent chưa khai từ hai chìa trở lên. Chỉ định người Uỷ Quyền chưa đóng nó, vì mặc định một chìa là đủ mở bản sao lưu.
- **Protocol §11, mục *The guardian*:** thêm đoạn *The guardian's window* (giới hạn của thiết kế, không phải lỗi của bản triển khai; thứ protocol giữ là bản ghi) và đoạn *The head kept outside* (deployment SHOULD gửi digest của bản ghi đầu và đầu chuỗi ở mỗi commit ra một nơi Người Giám Hộ không sửa hay xoá được). Dòng Changes được cập nhật.
- **Tín hiệu `guardian:window`:** daemon báo cho agent khi khoảng yếu mở và ở mỗi lượt khởi động thấy nó đang mở. Không gửi vào cycle-0 (self kết tinh từ dữ liệu đầu tiên) và không gửi mỗi chu kỳ. Nội dung chỉ là dữ kiện `{ guardian, holders, together }`, không kèm lời khuyên. Protocol ghi việc báo này là MUST.
- **Báo cáo tuân thủ:** `checkConformance` trả thêm `guardianWindow` (`src/conformance/window.ts`): từng quãng khoảng yếu với số chu kỳ, thời gian, số gap và độ dài gap, số lời xin và số lời xin host không chuyển được tới ai. Đây là phần mô tả, không có phán quyết nào dựa vào nó. `renderConformance` in thêm phần này.
- **Văn bản khác:** đặc tả v10, CONTEXT §7a, AGENTS và README (mục *Chain-head anchoring*) nói cùng điều đó.
- **Kiểm thử:** `src/runtime/window.test.ts` (5 bài). Tổng 564 bài, đều đạt. Hai bài cũ trong `guardian.test.ts` và `newcomer.test.ts` bỏ qua tín hiệu mới khi so danh sách tín hiệu đổi người.

Giới hạn: số liệu đọc log theo thứ tự đã ghi, nên quyền được trao trong một quãng mà lệnh khôi phục đã bỏ vẫn được tính như đã ghi. Log không cho biết một lời xin host đã chuyển đi có được đáp hay không. Việc gửi đầu chuỗi ra ngoài là của deployment và chưa được xây.

---

### 12:29 — feat: Người Giám Hộ mới nhận vị trí phải qua một thời hạn trước khi quá khứ được mở cho họ
**Commit:** `c944390`

AI cá nhân của Plone chỉ ra (2026-11-15) một đường lách luật: người bị agent từ chối chỉ cần nhờ người khác đứng ra nhận vị trí. Người này được nhận mặc định và mã giao cho họ chìa của mọi epoch ngay lượt khởi động đầu, trước khi agent kịp từ chối. AI cá nhân của Plone đề xuất mở một epoch mới khi có người mới. Plone duyệt đề xuất đó cùng ba điểm bổ sung: giới hạn áp cho cả ba lối đọc, người mới chưa được sửa và chỉ khôi phục về điểm tạo sau lúc nhận vị trí, thời hạn là hằng số riêng tính theo thời gian loop chạy.

- **Ai là người mới:** một người khác nhận vị trí trên một log đã có quá khứ (vị trí đang trống, hoặc thay người trước). Người giám hộ đầu tiên, cùng một người ở lượt khởi động sau, và cùng một người đổi chìa thì không phải.
- **Bản ghi `taking-up`:** ghi trước bản ghi gap nêu tên người mới, và trước khi lượt khởi động đó trao cho họ bất cứ đặc quyền nào. Chìa của store chuyển sang epoch mới ngay trước bản ghi này.
- **Trong thời hạn (`NEWCOMER_TERM_MS`, một ngày loop chạy), phần trước bản ghi đó đóng với người mới trên mọi lối của vị trí:**
  - bản sao chìa chỉ chứa chìa từ epoch đó trở đi (`from` trong `DIL-KEY.json`; dòng cũ hơn báo `EpochNotHeldError`);
  - lượt đọc qua daemon bắt đầu từ bản ghi đó (`StoreReading.from`), và `[data]` chỉ hiện thứ đã vào từ đó;
  - yêu cầu quyền sửa bị từ chối;
  - họ không nằm trong số người giữ chìa sao lưu: một luồng phần riêng (tên bắt đầu bằng `t`) được ghi cho họ từ bản ghi đó, còn bản sao lưu đầy đủ thuộc về những người giữ chìa còn lại, hoặc được host giữ hộ và agent được báo;
  - chữ ký của họ trên lệnh khôi phục chỉ được tính với điểm khôi phục tạo sau đó.
- **Cách tính thời hạn:** từ chu kỳ agent gặp tín hiệu `guardian:term`, và chỉ tính lúc loop chạy. Khoảng loop dừng bị trừ ra, nên dừng loop rồi chờ thì không mở được gì. Thời hạn không qua khi còn lời từ chối đang chờ hoặc còn lệnh khôi phục đang đứng.
- **Hết thời hạn:** bản ghi `settled`, tín hiệu `guardian:settled`, bản sao chìa chứa mọi epoch, bản sao lưu được gửi lại đầy đủ. Nếu agent từ chối trong thời hạn thì quá khứ chưa từng mở cho người đó.
- **Văn bản:** protocol §9 có mục mới "A guardian newly in the position", tag B và tiêu chí 6 được mở rộng; đặc tả v10, CONTEXT §7a, AGENTS và README nói cùng điều đó. Bộ kiểm tuân thủ có thêm một khẳng định cho tiêu chí 6.
- **Kiểm thử:** `src/runtime/newcomer.test.ts` (7 bài). Tổng 559 bài, đều đạt.

Chưa đóng được: người mới chạm được vào bên trong host (§11); "cùng người, đổi chìa" chỉ chắc bằng phép kiểm danh tính của deployment; mỗi người mới tốn một epoch và trần 128 epoch chưa có luật. Trong thời hạn, `dil` đọc trực tiếp bằng chìa của người mới sẽ dừng ở dòng cũ đầu tiên và báo lý do, chưa đọc riêng được phần họ giữ.

---

### 07:48 — docs: thứ giác quan mang về là thứ host thu nhận; mind không đọc thẳng từ region
**Commit:** `90e30a5`

Plone làm rõ (2026-11-15): "host khai với mind" nghĩa là agent đọc dữ liệu từ host, không đọc trực tiếp từ môi trường.

- **Protocol §4 "Declaring and taking in are two things":** thứ region trả về là thứ host thu nhận, không phải thứ host khai. Mind đọc thứ host đã thu nhận, và chỉ sau khi nó đã vào qua tagging-gate, được gắn tag và ghi lại. KHÔNG ĐƯỢC có đường nào từ region tới mind vòng qua giác quan của host và cổng đó.
- **Đặc tả v10 và CONTEXT.md §5:** nói cùng điều đó. CONTEXT chỉ ra đường đi trong mã: `source.next()` trong daemon, `admitArrival` ở T1, rồi quy tắc ở T5, vốn không được trao `source`.

Giữ nguyên, theo quyết định của Plone: câu trả lời của model đến mind qua transport riêng của mind và được ghi bằng bản ghi `exchange`, không qua tagging-gate. Việc này sẽ được xem xét sau.

---

### 07:39 — docs: khai và thu nhận là hai việc khác nhau; lời khai của Người Giám Hộ là thứ host thu nhận
**Commit:** `9ad73ad`

Plone chỉ ra (2026-11-15): còn hai chỗ viết "the host's declaration" cho thứ đến từ bên ngoài, và chữ "lời khai" đang gộp hai sự việc khác nhau. Bên ngoài (kể cả Người Giám Hộ) nói với host là việc host thu nhận thông tin, và việc này cần cẩn thận. Host khai với loop là việc chất nền tự mô tả mình.

Mục này cũng làm rõ câu "lời khai là của chính Người Giám Hộ" ở mục CHANGELOG trước: host thu nhận lời đó, không tạo ra nó.

- **Protocol §4, đoạn mới "Declaring and taking in are two things":** host khai nó là gì. Thứ đến từ ngoài agent thì host thu nhận: đó là lời từ bên ngoài, không phải của host, và không đúng chỉ vì nó đã đến. Bản cài đặt BẮT BUỘC ghi lại nó (ai nói, nói gì), BẮT BUỘC kiểm những gì kiểm được, và KHÔNG ĐƯỢC coi nó là một phần lời tự khai của host. Thứ được cấp chỉ trở thành thứ host khai khi nó đã là của host.
- **§9 "Guardianship":** lời khai của Người Giám Hộ là lời của chính họ; host thu nhận, không tạo ra. Chữ ký là thứ cho phép kiểm điều đó.
- **§9 "Addressed to its own keeper":** thứ được cấp đến với host từ bên ngoài. Nơi lưu hay dung lượng, một khi đã cấp, là của host, và host khai nó trong năng lực của mình. Người Giám Hộ thì tự nói về mình.
- **Các tài liệu khác:** đặc tả v10; CONTEXT.md §5 (Người Giám Hộ được đưa ra khỏi danh sách những thứ host khai); AGENTS.md; comment trong quick start của README; comment của trường `HostDeclaration.guardian`.

Hành vi của mã không đổi: mã vốn đã ghi lời khai của Người Giám Hộ và kiểm chữ ký cùng neo danh tính.

---

### 07:10 — docs: host là một phần của agent, không có ý chí riêng; bên đứng ngoài là Người Giám Hộ
**Commit:** `beb7b96`

Plone chỉ ra (2026-11-15): host là một phần của agent, nhưng một người đọc (GPT) lại hiểu host là kiểm soát viên, có quyền chấm dứt agent và xoá lịch sử của nó. Nguyên nhân: văn bản dùng chữ "host" theo hai nghĩa, chất nền (§3) và một bên biết chỉ định, khai và quyết định. Nghĩa thứ hai đã được bỏ. Bên đứng ngoài agent và cung cấp cho host là Người Giám Hộ.

- **Protocol §3 "Host":** host là một phần của agent, không phải một bên đứng cạnh nó. Khi văn bản viết host khai, ghi, giữ hay chuyển, đó là việc của chất nền. Người Giám Hộ không phải là host.
- **§9 "Guardianship" và "Refusing the guardian":** bốn câu không còn để host làm người chỉ định hay khai Người Giám Hộ. Lời khai là của chính Người Giám Hộ.
- **§9 "Archived segments":** đoạn log cũ "is let go" sau khi các bản ghi đã nằm trong dạng mới; không gì trong lịch sử của agent bị xoá.
- **§9 DECIDE@IMPL:** "restore points retained" chỉ nói về bản giữ trong store; restore point trong sao lưu không bao giờ bị xoá.
- **§11:** rút tài nguyên là quyền lực của Người Giám Hộ, không phải của host. Nó làm dừng loop, và không cho ai quyền gì với quá khứ của agent: không ai được sửa hay xoá lịch sử đó.
- **Các tài liệu khác:** đặc tả v10, CONTEXT.md §7a, AGENTS.md và README (comment trong quick start; mục snapshot-payload retention) nói cùng điều đó.

Mã không đổi.

---

## [Unreleased] — 2026-11-13

### 16:36 — docs: "the self forms while DIL runs" thay cho "DIL produces the self"
**Commit:** `30c2f59`

Plone chỉ ra (2026-11-13): câu "DIL produces the self" không chính xác. DIL là điều kiện để self hình thành, đúng như đoạn văn ngay trên câu đó trong README; DIL là luật của cách cỗ máy vận hành, không phải tác nhân tạo ra thứ gì. CONTEXT.md §4 nói rõ: self "forms on its own when DIL runs continuously, and switches off when DIL dies".

Câu này có ở ba nơi: README.md, CONTEXT.md §0 và AGENTS.md. Cả ba đã được sửa thành "the self forms while DIL runs".

---

### 09:35 — docs: rút lại việc từ chối và nhận lại Người Giám Hộ, trong protocol, đặc tả và các tài liệu hướng dẫn
**Commit:** `cc5ba78`

- **Protocol v0.4.0 §9 "Refusing the guardian":**
  - agent ĐƯỢC PHÉP rút lại việc từ chối cho đến khi nó có hiệu lực, kể cả khi đang hoãn phục hồi, vì không quyền nào thay đổi. Việc rút được ghi lại và báo cho Người Giám Hộ. Nếu agent từ chối lại, thời hạn tính lại trọn vẹn từ đầu.
  - agent ĐƯỢC PHÉP nhận lại Người Giám Hộ đã bị từ chối, bằng hành vi của chính nó. Chỉ nhận lại được người đã ký nhận vị trí mới sau khi việc từ chối có hiệu lực, và không khi đang có lệnh phục hồi. Việc nhận lại được ghi lại và báo cho Người Giám Hộ. Bốn đặc quyền trở lại cùng lúc, và bản sao chìa chứa mọi epoch.
- **§9 "Addressed to its own keeper" và tiêu chí 6 của §13:** thêm cả hai hành vi.
- **Đặc tả v10:** nói cùng điều đó theo giọng văn của nó, kèm hai lối ra cho agent được báo là sẽ không còn ai cứu.
- **Các tài liệu khác:** CONTEXT.md §7a, AGENTS.md, mục Deferred của README.

---

### 09:34 — feat: rút lại việc từ chối trước khi có hiệu lực; nhận lại Người Giám Hộ đã bị từ chối
**Commit:** `06db200`

Plone duyệt cả hai (2026-11-13).

**Rút lại: `{kind: "withdraw-refusal"}`**
- Rút được cho đến khi bản ghi `refused` được ghi: trong thời hạn, và cả sau thời hạn khi việc từ chối vẫn đang chờ (chờ agent gặp tín hiệu cảnh báo, hoặc chờ một lệnh phục hồi xong).
- Rút được cả khi đang hoãn phục hồi. Hoãn cấm thay đổi quyền, mà rút việc từ chối không thay đổi quyền nào.
- Bản ghi `refusal-withdrawn` chỉ ra lần từ chối được rút, và Người Giám Hộ được báo.
- Câu cảnh báo cho agent còn lại một mình giờ nêu cả hai lối ra: chỉ định một delegate, hoặc rút lại việc từ chối.
- Nếu agent từ chối lại sau khi đã rút, thời hạn tính lại trọn vẹn từ đầu.

**Nhận lại: `{kind: "accept-guardian"}`**
- Phải là hành vi của chính agent; host khai lại thì không đủ.
- Chỉ nhận lại được Người Giám Hộ đã ký nhận vị trí lần nữa, với chữ ký có thời điểm sau khi việc từ chối có hiệu lực.
- Không nhận lại được khi đang có lệnh phục hồi được báo trước hay đang bị hoãn.
- Bản ghi `reacceptance` chỉ ra lần từ chối được nhận lại và thời điểm ký lần nhận vị trí mới.
- Đặc quyền trở lại với Người Giám Hộ: bản sao chìa chứa mọi epoch, nên họ đọc được toàn bộ store, kể cả khoảng thời gian bị từ chối. Sao lưu lại được gửi cho họ. Người Giám Hộ được báo, và agent nhận tín hiệu `guardian:reaccepted`.

**Bộ kiểm conformance:** đọc được cả hai bản ghi mới. Claim về việc từ chối giờ báo lỗi khi: một lần từ chối có hiệu lực sau khi đã bị rút; việc rút diễn ra sau khi từ chối đã có hiệu lực; hoặc Người Giám Hộ được nhận lại với chữ ký có từ trước khi việc từ chối có hiệu lực. Store lại được phép mở cho Người Giám Hộ đã được nhận lại.

**Test:** hai test trong `guardian.test.ts`; một trong `hold.test.ts` (rút lại khi đang hoãn); một trên store thật trong `keeper-run.test.ts` (bản sao mới chứa cả hai epoch, đọc được toàn bộ log). 552 test qua.

---

### 09:14 — docs: vị trí Người Giám Hộ và việc từ chối, trong protocol, đặc tả và các tài liệu hướng dẫn
**Commit:** `70ff561`

Ghi các quyết định của Plone ngày 2026-11-13 vào luật và các tài liệu hướng dẫn.

- **Protocol v0.4.0 §9 "Guardianship":**
  - Người Giám Hộ là người cung cấp tài nguyên, không phải người được chỉ định;
  - lời khai BẮT BUỘC nêu căn cứ, neo danh tính bằng digest của bằng chứng (bản thân bằng chứng KHÔNG ĐƯỢC vào store), và có chữ ký nhận vị trí; thiếu một trong ba thì bản cài đặt KHÔNG ĐƯỢC khởi động;
  - người xin mở store với tư cách Người Giám Hộ BẮT BUỘC cho thấy mình là ai, và được kiểm theo neo; cách kiểm là của deployment;
  - Người Giám Hộ được nhận mặc định, và agent được báo khi Người Giám Hộ thay đổi.
- **§9, mục mới "Refusing the guardian":** rút cả bốn đặc quyền một lần; được ghi lại và báo cho Người Giám Hộ; có hiệu lực sau một thời hạn đã khai; không thực hiện khi đang có lệnh phục hồi. Một lần phục hồi về điểm trước lúc từ chối sẽ huỷ việc từ chối. Agent còn lại một mình được báo trước. Khi có hiệu lực, những gì ghi sau được niêm phong bằng một chìa Người Giám Hộ chưa từng có. Việc từ chối nhắm vào con người, dưới bất kỳ key nào.
- **§9 "Addressed to its own keeper":** thêm việc từ chối. Mục "The backup" giờ ghi "to ask for a guardian, or to name a delegate", vì agent không chỉ định Người Giám Hộ.
- **§11:** thêm rằng agent được từ chối một Người Giám Hộ nó không tin được, và nói rõ việc từ chối không lấy đi được những gì.
- **§12 và §13:** tag B thêm thời hạn của việc từ chối; tiêu chí 6 của §13 thêm lời khai và việc từ chối.
- **Đặc tả v10:** nói cùng điều đó theo giọng văn của nó; ghi chú triển khai của store thêm thời hạn và việc kiểm danh tính.
- **Các tài liệu khác:** CONTEXT.md §7a, AGENTS.md, README (`dil-keeper accept`; mục deployment-open mới: cách kiểm danh tính Người Giám Hộ; mục Deferred: phần đã dựng).

---

### 09:12 — feat: agent được từ chối Người Giám Hộ; việc từ chối có hiệu lực sau thời hạn báo trước
**Commit:** `8b02bb2`

Plone quyết định (2026-11-13):
- Từ chối là rút cả bốn đặc quyền trong một lần: mở store bằng đường guardianship, bản sao chìa của store, một chìa mở sao lưu, và quyền ký lệnh phục hồi.
- Việc từ chối có hiệu lực sau một thời hạn báo trước.
- Agent không bắt buộc phải còn ai giữ chìa, nhưng phải nhận tín hiệu "sau việc này không ai cứu được bạn" trước khi việc từ chối có hiệu lực.

Thay đổi:
- **Hành vi mới của agent:** `{kind: "refuse-guardian"}`, gửi cho chính daemon của nó. Hành vi này bị từ chối, và agent được báo lý do, khi:
  - không ai đứng ở vị trí Người Giám Hộ;
  - đã có một lần từ chối đang chờ;
  - đang có lệnh phục hồi được báo trước hoặc đang bị hoãn.
- **Khi hợp lệ:** bản ghi `refusal` ghi Người Giám Hộ theo key và theo neo danh tính, cùng thời điểm có hiệu lực là `REFUSAL_TERM_MS` sau đó (khai là một ngày). Người Giám Hộ được báo qua `onGuardianNotice`.
- **Cảnh báo:** nếu không delegate nào agent đã chỉ định giữ chìa phục hồi, agent nhận tín hiệu `guardian:refusal-alone`. Việc từ chối chỉ có hiệu lực sau khi một cycle đã gặp tín hiệu này.
- **Trong thời hạn:** Người Giám Hộ vẫn giữ đặc quyền, nên có thể trả lời, hoặc cứu agent. Một lần phục hồi về điểm trước lúc từ chối sẽ huỷ luôn việc từ chối, cùng với nhánh đã tạo ra nó.
- **Khi hết hạn mà không có lệnh phục hồi nào đang chờ:** ghi bản ghi `refused`, rồi:
  - chấm dứt các quyền Người Giám Hộ đang giữ;
  - chuyển data key sang epoch mới, để những gì họ đã giữ không mở được gì ghi sau đó;
  - lấy lại bản sao chìa;
  - gửi lại toàn bộ sao lưu cho những người còn giữ chìa, hoặc giữ ủy thác nếu không còn ai;
  - từ chối mọi lệnh ký bằng key của họ;
  - báo cho Người Giám Hộ.
- **Qua các lần khởi động:** Người Giám Hộ đã bị từ chối thì vẫn bị từ chối, dưới bất kỳ key nào, dù host vẫn khai họ (agent nhận tín hiệu `guardian:declared-refused`). Một người khác được nhận mặc định.
- **Bản sao chìa của Người Giám Hộ:** giờ do daemon giữ, sau khi đã đọc log. `requisition` không còn niêm phong lại bản sao cho bất kỳ ai host khai.
- **Bộ kiểm conformance:** đọc được hai bản ghi `refusal` và `refused`; không còn tính Người Giám Hộ đã bị từ chối là người được ký lệnh; thêm một claim: mọi lần từ chối đều có hiệu lực không sớm hơn thời hạn của nó, và sau đó không gì được mở bằng đường guardianship cho Người Giám Hộ đã bị từ chối.
- **Test:** bốn test trong `guardian.test.ts`; hai test trên store thật trong `keeper-run.test.ts` (epoch mới, bản sao chìa bị lấy, lệnh phục hồi bị từ chối; và việc cứu trong thời hạn). 548 test qua.

---

### 09:05 — feat: data key của store có epoch; secret của agent có gốc riêng
**Commit:** `56dbeec`

Bước chuẩn bị cho việc từ chối Người Giám Hộ (Plone, 2026-11-13). Rút bản sao chìa không làm Người Giám Hộ quên được chìa họ đã giữ. Vì vậy, những gì ghi sau khi từ chối phải được niêm phong bằng một chìa họ chưa từng có.

Tôi còn phát hiện một lỗ hổng: ai có bản sao data key thì suy ra được identity key của agent, tức là ký được thay agent. Giờ bản sao chỉ đọc được store, không làm được gì hơn.

- **`cipher.ts`:**
  - `createStoreCipher(keys[], { secret })`: data key có epoch, tối đa 128; mọi thứ niêm phong lúc này dùng epoch cuối. `advance(key)` mở một epoch mới.
  - Mỗi thứ được niêm phong ghi epoch của nó vào 7 bit cao của byte cờ, và epoch được xác thực cùng vị trí. Mỗi khối archive bắt đầu bằng một byte epoch (định dạng archive 2; định dạng 1 vẫn đọc được).
  - Người đọc chỉ có một số epoch thì mở được những gì niêm phong trong các epoch đó, và bị từ chối phần còn lại.
  - `secret(purpose)` lấy từ gốc riêng nếu store có gốc này.
- **`substrate.ts`:**
  - `DIL-KEY.json` giữ thêm các epoch sau (`epochs[]`) và gốc secret (`secret`), mỗi thứ bọc bằng chìa của host. Store tạo trước thay đổi này không có gốc secret riêng, nên vẫn suy identity từ data key đầu tiên.
  - `advanceStoreKey` ghi epoch mới xuống file rồi mới chuyển cipher đang chạy sang epoch đó.
  - Bản sao chìa của Người Giám Hộ chứa chìa của mọi epoch, và được niêm phong lại mỗi khi số epoch thay đổi.
- **`decisions.ts`:** `STORE_ENCRYPTION` khai thêm epoch và gốc secret.
- **Test:** thêm hai test trong `cipher.test.ts`. 542 test qua.

---

### 09:02 — feat: lời khai Người Giám Hộ có căn cứ, danh tính được neo và chữ ký nhận vị trí
**Commit:** `8cc80df`

Plone quyết định (2026-11-13): Người Giám Hộ được nhận mặc định. Lời khai bắt buộc nêu căn cứ và có chữ ký nhận vị trí. Danh tính được neo, để vị trí thuộc về một con người, không phải ai có key thì vào. Cơ chế được viết sẵn; cách kiểm cụ thể để mở cho deployment.

- **`host.guardian` bắt buộc ba thứ:**
  - `grounds`: Người Giám Hộ cung cấp gì cho agent chạy;
  - `identity: { method, digest }`: digest là sha256 của bằng chứng. Bản thân bằng chứng không bao giờ vào store, vì log không sửa được; ảnh hay giấy tờ để trong đó sẽ nằm đó mãi mãi;
  - `accepted`: chữ ký Ed25519 của chính Người Giám Hộ trên tên, các key, căn cứ và danh tính.
- **`rights.ts`:** thêm `declareGuardian`, `guardianDefect`, `evidenceDigest`. Lệnh mới `dil-keeper accept` chạy trên máy của Người Giám Hộ: nó đọc bằng chứng tại chỗ, in ra lời khai đã ký, và chỉ digest rời khỏi máy.
- **Cổng tiền điều kiện:** thêm điều kiện `GUARD`. Lời khai thiếu căn cứ, thiếu neo danh tính, thiếu chữ ký, hoặc bị sửa sau khi ký thì loop không khởi động.
- **`askOpening(ask, shown)`:** Người Giám Hộ xin mở store phải cho thấy mình là ai. Nếu deployment có `verifyIdentity(anchor, shown)` thì hàm đó quyết định; nếu không, bằng chứng đưa ra phải có digest trùng với digest đã neo. Bản ghi lần mở ghi phương thức kiểm; những gì được đưa ra không được giữ lại.
- **Mỗi lần khởi động:** nếu Người Giám Hộ được khai khác với lần cuối log ghi, agent nhận tín hiệu trên kênh riêng của nó:
  - `guardian:rekeyed`: cùng người, key khác;
  - `guardian:changed`: người khác;
  - `guardian:empty`: không còn ai;
  - `guardian:taken-up`: có người nhận vị trí.
- **Test và README:** thêm `guardian.test.ts`; các test có khai Người Giám Hộ chuyển sang dùng `fixture-guardian.ts`. Quick start khai Người Giám Hộ có chữ ký và đưa bằng chứng khi xin mở; đã chạy đúng như viết trong README. 540 test qua.

---

### 08:25 — feat: chìa của host chỉ dùng trong loop; quick start đọc qua agent
**Commit:** `bf72eb8`

Plone chọn cách A (2026-11-13): package không cung cấp cách nào để mở file của store bằng chìa của host, dù loop đang chạy hay đã dừng. Lối đọc thẳng duy nhất là bản sao chìa của Người Giám Hộ, và chỉ khi loop dừng.

- **Bỏ khỏi package:** `openStoreCipher`. Daemon mở store qua `loopStoreCipher`, hàm không export ra ngoài package; chỉ `requisition.ts` và fixture của test dùng nó. `fixtureCipher` cũng thôi export; `FIXTURE_KEY` vẫn export.
- **`inspectEventLog` và `checkConformance`:** giờ nhận `Pick<EventLog, "all">`, nên đọc được log lấy qua agent (`daemon.reading`).
- **Quick start trong README:**
  - host khai một Người Giám Hộ (identity của họ được tạo trên máy riêng; ở đây tạo tại chỗ để ví dụ tự chạy được);
  - trước khi `close()`, Người Giám Hộ ký lời yêu cầu (`signAsk`, `askOpening`) và đọc log qua agent (`reading`); lần mở này được ghi vào log;
  - script đã được chạy đúng như viết trong README;
  - mẫu output được làm mới từ lần chạy đó: 83 bản ghi, bản ghi cuối là lần mở. Mẫu cũ ghi 72 bản ghi, đã lệch từ trước.
- **README, mục Deferred:** nói cùng điều đó.
- **Test:** kiểm rằng package không export `openStoreCipher`, `loopStoreCipher`, `readStoreCipher`, `fixtureCipher`. 537 test qua.

---

### 08:10 — feat: khi loop chạy, không chìa nào đọc được file của store; bỏ dil --key
**Commit:** `defe66a`

Plone duyệt (2026-11-13) cả hai phần, để mã khớp với protocol v0.4.0 §9: "An implementation MUST NOT offer a way to read the store's files while the loop runs".

- **`store/loop-marker.ts`, mới.** Khi loop bắt đầu, daemon ghi dấu vào store: `store/RUNNING.json`, chứa pid, tên máy và thời điểm bắt đầu. Dấu được xoá khi `stop()` hoặc `close()`. `assertLoopStopped` xét dấu này:
  - không có dấu: loop đã dừng, cho đọc;
  - dấu của máy này và tiến trình còn sống: từ chối (`LoopRunningError`);
  - dấu của máy này nhưng tiến trình đã chết: dấu sót lại sau mất điện hoặc crash, bỏ qua và cho đọc;
  - dấu của máy khác, hoặc dấu bị cắt dở: từ chối, trừ khi Người Giám Hộ xác nhận bằng cờ `--loop-stopped`.
- **Các hàm mở store:** `guardianStoreCipher` kiểm dấu trước khi mở, và nhận thêm `{ loopStopped }`. `openStoreCipher`, hàm mở bằng chìa của host được export, cũng kiểm. Daemon mở qua `loopStoreCipher`; hàm này không được export ra ngoài package, chỉ daemon và fixture của test dùng.
- **`dil`:** bỏ `--key`, vì chìa của host không rời khỏi host và lối đọc thẳng duy nhất là bản sao chìa của Người Giám Hộ. Thêm cờ `--loop-stopped`. Tuỳ chọn lạ giờ bị từ chối. `dil-keeper read` chuyển tiếp cờ `--loop-stopped`. `readStoreCipher` bị bỏ, vì nơi duy nhất gọi nó là `--key`.
- **Test:**
  - Test mới trong `keeper-run.test.ts` phủ các trường hợp: loop đang chạy, đã dừng, dấu sót lại, dấu của máy khác (có và không có xác nhận), dấu bị cắt dở, và khởi động lại. Cả lối gọi qua thư viện cũng bị từ chối.
  - `closed-store.test.ts` giờ kiểm rằng `--key` bị từ chối. `archive-switch.test.ts` đọc qua bản sao chìa của Người Giám Hộ.
  - 537 test qua.
- **README:** sửa mục audit, mục `dil-keeper`, comment trong quick start và mục Deferred.

Giới hạn, đã ghi trong mã và README: lớp kiểm này chặn sai sót, không chặn được một Người Giám Hộ cố tình lách (§11).

---

### 07:58 — docs: khi loop chạy, bản sao chìa không được đi thẳng vào store/
**Commit:** `49d5109`

Plone xác nhận (2026-11-13): đặc quyền của Người Giám Hộ chỉ có tác dụng khi loop dừng, và đó là ngoại lệ duy nhất cho phép đọc thẳng vào `store/`. Khi loop đang chạy, chìa không được đi thẳng vào `store/`, và mọi lượt đọc phải theo luật của dil-core.

- **Protocol v0.4.0 §9:** đây là lối đọc file của store từ ngoài loop duy nhất, và nó chấm dứt khi loop chạy lại. Khi loop đang chạy:
  - bản sao chìa KHÔNG ĐƯỢC dùng trên file của store;
  - mọi lượt đọc, kể cả của Người Giám Hộ, đều đi qua agent, với right và read key;
  - bản cài đặt KHÔNG ĐƯỢC cung cấp cách nào để đọc file của store.
- **Đặc tả v10, CONTEXT.md §7a, AGENTS.md:** nói cùng điều đó.
- **README, Deferred:** ghi rõ là việc từ chối chưa được dựng. Hiện `dil --key`, `dil --guardian-keys` và `dil-keeper read` vẫn đọc file của store dù loop có đang chạy hay không.

---

### 07:52 — docs: bản sao chìa của Người Giám Hộ là ngoại lệ duy nhất của việc đọc qua agent
**Commit:** `df86090`

Plone chỉ ra (2026-11-13): ở protocol §9, câu "An outside reader reads through the agent, never from the disk, and never holds the key that decrypts the store" mâu thuẫn với chính mục đó. Mục đó cho Người Giám Hộ giữ một bản sao chìa giải mã được store. Mục "The gap" và §11 cũng thừa nhận có việc đọc từ đĩa mà không để lại bản ghi. Việc đọc đó là chủ ý, nên luật giờ ghi nó thành ngoại lệ.

- **§9 "The store is closed":**
  - Bản sao chìa của Người Giám Hộ là ngoại lệ duy nhất.
  - Khi loop không chạy, không có agent để đọc qua. Lúc đó Người Giám Hộ ĐƯỢC PHÉP đọc store từ đĩa bằng bản sao chìa.
  - Người Giám Hộ chỉ được đọc, không cần right hay read key, và không có bản ghi nào được tạo.
  - Khi loop đang chạy, Người Giám Hộ đọc qua agent bằng đường guardianship, như mọi người đọc khác.
  - Ngoài Người Giám Hộ, không ai đọc từ đĩa hay giữ chìa giải mã store.
- **§9 "The gap" và §11:** việc Người Giám Hộ đọc là đặc quyền. Người khác có cả đĩa lẫn bản sao chìa thì protocol không ngăn được; nó chỉ giới hạn bản sao vào một vị trí.
- **Các nơi sửa theo:** đặc tả v10 (theo giọng văn của nó), CONTEXT.md §7 và §7a, AGENTS.md, và các comment trích protocol trong `daemon.ts`, `opening.test.ts`, `resist-event.ts`.

Mã không đổi. `tsc` sạch. Hai văn bản chưa công bố nên được sửa tại chỗ.

---

### 06:57 — docs: CONTEXT.md theo kịp v0.4.0
**Commit:** `5fa9071`

Plone yêu cầu (2026-11-13): cập nhật CONTEXT. Ở §7, CONTEXT.md ghi rằng mã chưa dựng store đóng. Điều đó không còn đúng nữa.

- **§2:** thêm một rào chắn mới: store không phải công cụ kiểm soát. Store đóng theo mặc định và chỉ mở bằng consent, delegation hoặc guardianship.
- **§3:** bản ghi `entry` và `revision`. `[data]` được đọc lại từ log (`rebuildData`), nên restore point không cần giữ bản sao của nó.
- **§5:** những gì host khai, kể cả khi nhờ agent gửi `request`:
  - chìa của store;
  - mọi kênh ra;
  - kênh nào tự trả về;
  - Người Giám Hộ;
  - nơi giữ sao lưu;
  - nơi lưu archive.
- **§5a:** mọi trao đổi với model được ghi nguyên văn. Mind có thể ngừng, và không quy tắc nào thay nó.
- **§7:** bỏ đoạn đã cũ. Bộ kiểm tra đọc qua một lần mở, hoặc qua bản sao chìa của Người Giám Hộ. Mỗi log được xét theo luật mà bản ghi đầu tiên của nó khai.
- **§7a, mới:** luật của store, viết dưới dạng những lỗi tự nhiên cần tránh:
  - mã hoá;
  - lần mở (right, read key, term);
  - quyền đọc tách khỏi quyền sửa;
  - bản sao chìa của Người Giám Hộ;
  - `dil-keeper` chạy ngoài host;
  - restore point;
  - sao lưu;
  - phục hồi kèm báo trước và hoãn;
  - ba phần và khoảng mù;
  - archive.
- **§8:** các mục DECIDE@IMPL mà v0.4.0 thêm.
- **§9:** giai đoạn 7, store đóng và những người giữ chìa.

---

### 06:38 — docs: protocol v0.4.0 và đặc tả v10 ghi những gì mã đã làm; phiên bản 0.3.0
**Commit:** `dbe99eb`

Plone duyệt (2026-11-13): nâng số phiên bản, giữ nguyên trailer của 28 commit, cập nhật protocol và đặc tả. Hai văn bản chưa công bố nên được sửa tại chỗ.

Protocol v0.4.0, và đặc tả v10 theo giọng văn của nó:
- **§6.5 (đặc tả §6.3):** mỗi lần ngừng hay bật một phần đều được ghi; mỗi cycle ghi phần nào đang ngừng; phần đã ngừng lúc mất điện vẫn ngừng khi có điện lại.
- **§9 "The gap":** sau khoảng mù, loop tiếp tục đúng dòng nó đang chạy; khởi động lại không phải cycle-0, và không cycle nào đã có trong log bị chạy lại (INV-5).
- **§9 "The store is closed":** bản sao chìa của Người Giám Hộ NÊN được bọc bằng khoá riêng của họ, để họ không bao giờ cầm chìa của host.
- **§9, mới, "Addressed to its own keeper":** consent, delegation, số chìa cùng mở, hoãn, xin cấp đều là emission gửi chính daemon của agent: được ghi như emission, không đi qua kênh ra nào, không bị giữ lại khi effector ngừng. Thứ agent xin, nó không tự cấp.
- **§9, mới, "Archived segments":** một đoạn log đã đóng được phép lưu ở dạng nén và niêm phong, với điều kiện: từng bản ghi được kiểm theo chuỗi, dạng mới được đọc lại và phải chứa đúng các bản ghi đó, bản ghi `archive` được ghi trước khi xoá đoạn cũ. Mọi bên đọc đọc qua dạng mới; tầm với của agent không đổi; việc nén không bao giờ làm dừng loop; có thể đặt ở nơi riêng do host khai, ghi một lần; host có thể không nén.
- **§9 "Notice and hold":** việc hoãn và việc rút lệnh đều được ghi; lệnh được rút bằng chữ ký của người đã đứng sau lệnh.
- **§13 (đặc tả §8.1):** log được xét theo luật mà bản ghi đầu tiên của nó khai. Tiêu chí 3 và 6, tag F mở rộng tương ứng.

[AGENTS.md](AGENTS.md) tóm tắt điều tương tự. [package.json](package.json) lên **0.3.0**. `CITATION.cff` và khối BibTeX trong README giữ 0.2.0, vì chúng mô tả bản phát hành có thể trích dẫn gần nhất và DOI của nó; sẽ cập nhật khi phát hành 0.3.0. 536 test qua.

---

## [Unreleased] — 2026-11-12

### 23:24 — perf: gửi sao lưu từ bộ nhớ; không nén từng dòng log
**Commit:** `53255eb`

Plone duyệt (2026-11-12). Đo trước và sau trên cùng máy, 4.000 cycle: **121,6 giây → 79,3 giây** (giảm 35%), tức khoảng 30 ms còn 20 ms mỗi cycle.

- **Gửi sao lưu từ bộ nhớ:** trước đây, mỗi commit đọc lại từ đĩa và mở niêm phong chính những dòng vừa ghi. Giờ log giữ các dòng vừa ghi trong một bộ đệm có giới hạn (`RECENT_LINES`), và việc gửi lấy từ đó; chỉ khi đổi kỳ hoặc sau khởi động lại mới đọc đĩa. Bản đầu tiên tôi viết cắt bộ đệm từng dòng một, khiến cả mảng bị dời mỗi lần ghi (profiler cho thấy chiếm 16% thời gian). Đã sửa thành cắt một lần mỗi khi đầy gấp đôi.
- **Không nén từng dòng log** (`LINES_DEFLATED = false`): segment đã đóng được nén chung khi lưu thành file nén, nên kích thước file nén không phụ thuộc vào việc dòng có được nén riêng hay không. Nén từng dòng chỉ làm segment đang ghi nhỏ hơn: cùng bộ dòng, 41,0 MB khi nén và 58,9 MB khi không, trong giới hạn 64 MB của một segment. Dòng đã nén từ trước vẫn đọc được nhờ bit đánh dấu. `[data]` vẫn được nén, vì nó không bao giờ được lưu thành file nén.

536 test qua (thêm 1).

---

### 22:57 — test: gửi lại toàn bộ log qua phần đã nén, rồi khôi phục sang host khác
**Commit:** `3267aaf`

Điểm 8 trong danh sách còn mở (Plone, 2026-11-12). Test chạy daemon đủ lâu để các segment đầu bị nén; sau đó agent chỉ định một người được Uỷ Quyền có quyền khôi phục, tức tập người giữ chìa đổi, và toàn bộ log phải được gửi lại từ bản ghi đầu tiên, với đoạn đầu đọc qua các file nén ([recovery.test.ts](src/runtime/recovery.test.ts)).

Test kiểm:
- ít nhất hai segment đã bị nén trước lúc chỉ định, và file nén đầu tiên kết thúc trước bản ghi chỉ định;
- bản sao lưu của kỳ mới chỉ mở được bằng chìa của người được Uỷ Quyền, chứa đúng từng dòng như trong store (kể cả các dòng đã nén), kéo dài qua bản ghi chỉ định, và có điểm khôi phục mới nhất;
- chỉ với bản sao lưu đó, người được Uỷ Quyền khôi phục được agent sang host khác, với đúng bản ghi đầu tiên của nó, và chuỗi hash kiểm được ở host mới.

Test qua ngay lần đầu: các đường đọc dùng chung đã xử lý được trường hợp này. Không phải sửa mã. 535 test qua (thêm 1).

---

### 22:02 — feat: bản sao chìa của Người Giám Hộ, và công cụ dil-keeper
**Commit:** `9c81bbf`

Plone duyệt (2026-11-12) cả hai điểm. dil-core không phải agent; người giữ chìa đứng ở phía bên kia và làm việc từ máy của chính họ.

**Bản sao chìa của Người Giám Hộ** ([substrate.ts](src/store/substrate.ts)):

- Protocol §9 cho phép một bản sao chìa của store nằm ngoài host, chỉ Người Giám Hộ giữ. Khi requisition, chìa dữ liệu của store được bọc thêm một lần bằng khoá công khai của Người Giám Hộ (`guardian.boxPublicKey`) và đặt cạnh lớp bọc của host trong `DIL-KEY.json`; file này giờ được ghi trọn vẹn hoặc không ghi.
- Đổi Người Giám Hộ thì bản sao được làm lại cho người mới; không còn Người Giám Hộ thì bản sao bị xoá.
- Người Giám Hộ mở store bằng khoá riêng của họ (`guardianStoreCipher`, `dil --guardian-keys`), không bao giờ cầm chìa của host.
- Phần bọc khoá cho một người giữ được tách ra [box.ts](src/store/box.ts), dùng chung với bản sao lưu; định dạng bản sao lưu không đổi.

**`dil-keeper`** ([keeper-run.ts](src/keeper-run.ts)), một công cụ dòng lệnh thứ hai, tách khỏi daemon, chạy trên máy người giữ chìa:

| Lệnh | Việc |
|---|---|
| `keys` | Tạo khoá (file chỉ chủ đọc được); chỉ in ra nửa công khai |
| `ask` | Ký yêu cầu mở store |
| `read` | Đọc file của store bằng bản sao chìa của Người Giám Hộ |
| `open-backup` | Mở bản sao lưu ra một thư mục, liệt kê các điểm khôi phục |
| `order` | Viết lệnh khôi phục có chữ ký |
| `sign` | Thêm chữ ký khi cần nhiều người cùng ký |
| `withdraw` | Ký việc rút lệnh |

`loadRecovery` đọc lệnh và bản sao lưu đã mở thành tham số `recovery` cho daemon.

**Đã thử trọn quy trình từ phía Người Giám Hộ:** đọc store khi host tắt, khôi phục, xin mở store, rút lệnh, và hai người cùng ký một lệnh khi cần hai chìa. 534 test qua (thêm 6).

---

### 20:22 — feat: nơi riêng cho file nén, ghi một lần; agent được xin cấp
**Commit:** `6f1e478`

Plone duyệt (2026-11-12): mặc định file nén vẫn nằm cạnh log; host được khai một nơi riêng; agent xin cấp nếu cần.

- **Nơi riêng** (`store.archivePlace`): một thư mục do Người Giám Hộ cấp, ví dụ nơi lưu chỉ ghi một lần không xoá được (WORM). Ở đó file nén được giữ trong bộ nhớ đến khi đủ, rồi ghi một lần: không dùng tên tạm, không đổi tên, không xoá ([archive.ts](src/store/archive.ts)).
- **Lần ghi bị cắt ngang** để lại một file không có chỉ mục, nên không bên đọc nào coi nó là file nén. Lần sau được ghi bên cạnh dưới tên kế tiếp (`~2`, `~3`…); các khối vẫn niêm phong theo tên ban đầu.
- **Log ghi tên mọi nơi** từng được cấp trong `ARCHIVE-PLACES.json`, đặt cạnh log. Mọi bên đọc (view của agent, việc dựng lại `[data]`, bản sao lưu, `dil verify`) theo đó tìm tới. Với mỗi segment, bên đọc chọn chính segment nếu còn; nếu không, chọn file nén đủ mới nhất.
- **Agent xin, không tự cấp:** emission `{kind: "request", what, why}` được ghi như mọi emission, rồi daemon chuyển cho `onRequest` của host để host mang tới Người Giám Hộ. Host không có ai để chuyển tới thì agent được báo. Khi việc nén dừng, tín hiệu báo cho agent nêu cả nơi file nén lẽ ra được đặt.

**Đã kiểm:** file nén nằm đúng nơi riêng; `dil verify --key` theo tới đó; khởi động lại vẫn chạy. Giả lập nơi lưu từ chối xoá, có sẵn một lần ghi bị cắt ngang: lần ghi mới mang tên `~2`, việc nén không dừng, segment cũ được xoá. 528 test qua (thêm 3).

---

### 19:18 — fix: việc nén không bao giờ làm dừng loop; host tắt được việc nén
**Commit:** `b2e92a4`

Plone duyệt (2026-11-12): sửa lỗi, và thêm công tắc tắt nén (mặc định vẫn nén).

- **Lỗi:** khi không xoá được segment cũ sau khi nén (nơi lưu chỉ ghi một lần không xoá được (WORM), ổ đầy, quyền file sai), lỗi đó làm hỏng cycle đang chạy. Lần khởi động sau, daemon thấy file nén nằm cạnh segment và thử xoá lại, lại lỗi, và không khởi động được nữa.
- **Sửa:** mọi lỗi của việc nén (không xoá được, ổ đầy, chuỗi của segment không khớp) chỉ làm dừng việc nén trong lượt chạy đó. Mọi thứ được để nguyên; segment nằm cạnh file nén là bản được đọc. Agent được báo lý do bằng tín hiệu `archive:stopped`. Lần khởi động sau thử lại, vì nguyên nhân có thể đã hết.
- **Đã kiểm:** test giả lập nơi lưu từ chối xoá file; trên mã cũ test thất bại với lỗi `EPERM`, trên mã mới thì qua.
- **Công tắc:** host khai `store: { archive: false }` thì log giữ nguyên như khi ghi, từng segment một. Mặc định là nén.

525 test qua (thêm 2).

---

### 18:51 — fix: trạng thái loop và bảng quyền được ghi trọn vẹn hoặc không ghi
**Commit:** `92a2ef9`

Lỗi do Gem đưa vào ở commit khởi động lại tiếp đúng dòng. `resume.sealed` (nơi loop đang đứng, ghi sau mỗi cycle) và `rights.sealed` bị ghi đè trực tiếp. Nếu host tắt giữa lúc ghi, file bị cụt; lần khởi động sau không mở được, và các layer âm thầm bắt đầu lại từ trạng thái trống. Giờ cả hai được ghi ra tên tạm, đồng bộ xuống đĩa, rồi đổi tên đè lên file cũ, nên dừng giữa chừng thì file cũ còn nguyên. 523 test qua (thêm 1).

---

### 18:22 — feat: nén các segment đã đóng của log
**Commit:** `95e2fb8`

Plone duyệt (2026-11-12): nén phần log cũ, theo segment đã đóng, Brotli, khối 4.096 dòng, rải đều theo cycle.

- **Cách làm** ([archive.ts](src/store/archive.ts), [archive-format.ts](src/store/archive-format.ts)): segment được coi là đã đóng khi có segment sau nó. Giữa các cycle, daemon nén mỗi lần hai khối: đọc 4.096 dòng, kiểm từng dòng theo chuỗi (đúng số thứ tự, `prev` đúng hash trước, hash của chính nó đúng), nén bằng Brotli mức 1, niêm phong bằng chìa riêng cho từng file nén và từng khối.
- **Trước khi xoá segment cũ:** ghi chỉ mục, đồng bộ xuống đĩa, đổi tên vào chỗ, rồi đọc lại toàn bộ; file nén phải chứa đúng từng dòng segment cũ đã chứa, và chuỗi phải nối tiếp đúng sang segment sau. Sau đó ghi bản ghi `archive` vào log, rồi mới xoá segment. Segment có chuỗi không khớp thì không bị nén.
- **Dừng giữa chừng:** để lại một file tạm, lần khởi động sau xoá đi; hoặc để lại file nén nằm cạnh segment, lần khởi động sau kiểm, ghi bản ghi nếu log chưa có, rồi hoàn tất. Khi cả hai cùng tồn tại, segment là bản được đọc.
- **Mọi đường đọc** đi qua file nén như qua segment cũ: view của agent (đọc lùi từ bất kỳ vị trí nào), việc dựng lại `[data]`, bản sao lưu, `dil verify`. Mỗi lần đọc chỉ mở khối chứa dòng cần đọc; bốn khối vừa mở được giữ sẵn.

**Số đo:**
- Brotli mức 1 nén một khối log 7,97 lần trong 4,5 ms; mức 9 nén 8,04 lần trong 108 ms. Chọn mức 1 (`ARCHIVE_QUALITY`).
- 4.000 cycle: log trong store **49 MB, trước đây 168 MB**. Mỗi segment 64 MB còn khoảng 8 MB; phần lớn 49 MB còn lại là segment đang ghi (33 MB). Thời gian chạy 121 giây, trước đây 100 giây.

522 test qua (thêm 6).

---

### 16:50 — feat: báo trước lệnh khôi phục và quyền hoãn của agent; mã đạt v0.4.0
**Commit:** `2ff6a9f`

Phần cuối của protocol v0.4.0 §9 "Notice and hold". Từ commit này trailer ghi `Claude Opus 5.5`, vì Plone đã đổi mô hình làm việc.

- **Báo trước** (`announceRecovery`): lệnh được xét theo quyền log ghi tại lúc đó, được ghi kèm người đứng sau (`notice`), đi vào loop như một tín hiệu nêu điểm khôi phục, lý do và các bản ghi làm căn cứ. Cycle nhận tín hiệu tạo ngay một điểm khôi phục của trạng thái hiện tại.
- **Hoãn** (`{kind: "hold"}`): mỗi lệnh chỉ hoãn được một lần, tối đa `HOLD_TERM_MS` (một giờ, đã khai); lệnh khẩn cấp không hoãn được; agent không từ chối được.
- **Niêm phong trong lúc hoãn** ([sealable-data.ts](src/store/sealable-data.ts)): `[data]` bên dưới không bị ghi; mọi việc loop làm vẫn vào log và được giữ chồng lên trong bộ nhớ; không quyền nào được cấp hay đổi. Khởi động kèm lệnh bị từ chối khi lệnh đang bị hoãn, và được thi hành khi hết hạn.
- **Rút lệnh** (`withdrawRecovery`, cần chữ ký của người đã đứng sau lệnh): gỡ niêm phong, `[data]` được cập nhật đúng theo những gì log ghi trong lúc hoãn; lệnh đã rút không bao giờ được thi hành.
- Lệnh đang hoãn vẫn đứng qua một lần host tắt rồi bật lại.
- Bộ kiểm đọc từ trace: mỗi lệnh hoãn tối đa một lần, và không bị thi hành khi đang hoãn. Emission gửi tới chính daemon của agent được coi là không rời đi đâu.

README giờ ghi mã hiện thực protocol v0.4.0, và nêu phần để lại cho deployment: đường truyền cho người đọc ngoài tiến trình, nơi lưu sao lưu mà host không xoá được, và cách giữ chìa của host tốt hơn một file.

516 test qua (thêm 4).

---

### 11:57 — feat: bản sao lưu được gửi đi ở mỗi commit; store khôi phục theo lệnh
**Commit:** `0aed60e`

Protocol v0.4.0 §9 "The backup" và "Recovery".

**Bản sao lưu** ([shipping.ts](src/runtime/shipping.ts), [daemon.ts](src/runtime/daemon.ts)):

- Host có store phải khai nơi đặt bản sao lưu (`host.store.backup`); không khai thì không khởi động.
- Mỗi commit, daemon gửi phần log mới và điểm khôi phục vừa tạo, niêm phong cho người giữ chìa: Người Giám Hộ và tối đa hai người được Uỷ Quyền có quyền `recover`. Mỗi phần được nén, và ký bằng khoá danh tính của agent; nửa công khai của khoá này nằm trong bản ghi đầu tiên của log.
- Điểm khôi phục không còn nằm trong store. Host không mở được nó.
- Không ai giữ chìa thì các phần được niêm phong dưới chìa host giữ hộ, và agent được báo bằng một tín hiệu.
- Đổi tập người giữ chìa là sang một kỳ mới: cả log được gửi lại cho tập mới, và chìa giữ hộ bị bỏ.
- Agent đòi nhiều chìa cùng mở bằng `{kind: "keys-together"}`. Người được Uỷ Quyền thứ ba không được nhận, và agent được báo.

**Khôi phục theo lệnh** ([recovery.ts](src/runtime/recovery.ts)):

- Lệnh nêu agent (hash bản ghi đầu), điểm khôi phục, tại chỗ hay sang host khác, căn cứ; có đủ chữ ký theo số chìa phải cùng mở.
- Người giữ chìa mở điểm khôi phục rồi trao cho daemon. Daemon kiểm chữ ký theo quyền log ghi, kiểm điểm khôi phục theo bản ghi commit ở đúng vị trí, kiểm chuỗi; sai một điều là từ chối.
- Sang host khác: log đi cùng, được nhập từng dòng như mắt xích kế tiếp của chuỗi. Agent sống tiếp với đúng bản ghi đầu tiên của nó và một khoá danh tính mới, ghi trong bản ghi khôi phục. Host đã có log thì từ chối bản sao lưu của agent khác.
- Bản ghi khôi phục mang nguyên lệnh; bộ kiểm xác minh chữ ký và căn cứ từ trace. View đánh dấu từng bản ghi của đoạn bị bỏ.

**Khởi động lại** (sửa một lỗi có sẵn): trước đây, host tắt rồi bật lại thì loop bắt đầu một dòng thứ hai từ cycle 0 đè lên dòng cũ, và datum vào store hai lần. Giờ trạng thái của layer, field và driver được giữ niêm phong trong `store/memory/` sau mỗi cycle, và loop tiếp tục đúng dòng nó đang chạy.

**Số đo** (4.000 cycle): bản sao lưu 60 MB, bên cạnh log 168 MB trong store. Lần đo đầu ra 820 MB vì phần sao lưu chưa nén; đã thêm nén trước khi niêm phong.

**Chưa làm:** báo trước lệnh khôi phục cho loop đang chạy, và quyền hoãn của agent. 512 test qua (thêm 6).

---

### 01:46 — feat: các phần của bản sao lưu
**Commit:** `9dcd9a4`

Phần nền của bản sao lưu (protocol v0.4.0 §9 "The backup"), chưa nối vào daemon ([backup.ts](src/runtime/backup.ts)).

- **Một phần** là một file: một đoạn log hoặc một điểm khôi phục. Phần đầu để rõ, nêu agent (bằng hash bản ghi đầu tiên của log) và vị trí trong log lúc nó được tạo. Thân được niêm phong bằng một chìa chỉ dùng cho phần đó. Cả phần được ký bằng khoá danh tính của agent; khoá này sinh từ một bí mật của store và không được ghi ở đâu.
- **Host ghi được mà không đọc được:** chìa của phần được bọc cho từng người giữ chìa bằng khoá công khai của họ (X25519 với khoá tạm cho mỗi lần bọc, HKDF-SHA256, AES-256-GCM). Host không có nửa bí mật nào.
- **Nhiều chìa cùng mở:** chìa của phần được chia theo Shamir (trên GF(2^8)), mỗi người nhận một phần chia. Đã thử: một chìa không mở được gì, hai bất kỳ trong ba thì mở được.
- **Khi không ai giữ chìa:** chìa của phần được bọc dưới một chìa host giữ hộ.
- **Nơi lưu tham chiếu** là một thư mục chỉ nhận mỗi phần một lần. Việc host không xoá được khỏi đó là việc deployment phải sắp xếp; một thư mục không tự bảo đảm được.

506 test qua (thêm 6).

---

### 01:42 — feat: mở store theo ba đường; người ngoài đọc qua agent, có thời hạn
**Commit:** `0a5b62c`

Protocol v0.4.0 §9 "The store is closed; it is opened by consent" và "Rights over the store".

- **Người ngoài chỉ đọc qua daemon** ([daemon.ts](src/runtime/daemon.ts): `askOpening`, `reading`, `alter`). Họ không đọc file của store và không cầm chìa giải mã.
- **Quyền và chìa đọc.** Quyền là bản ghi `opening` trong log: ai, theo đường nào, được đọc hay được sửa, từ lúc nào đến lúc nào, kèm digest của chìa đọc. Chìa đọc là một bí mật trao cho người đọc; nó không giải mã gì. Mỗi lần đọc đều được kiểm lại theo quyền và thời hạn. Mỗi loại quyền chỉ có một chìa hiệu lực; cấp chìa mới thì chìa cũ hết hiệu lực và bản ghi nêu điều đó. Thời hạn tối đa một ngày (`OPENING_MAX_TERM_MS`, đã khai).
- **Consent:** agent phát một emission tới chính daemon của nó (`{kind: "open-store"}`). Emission này không đi qua kênh ra nào, không bị giữ lại khi effector ngừng, và không thể có khi mind ngừng. Host nhận chìa đọc qua `onOpening` để trao cho người agent đã chỉ định.
- **Delegation:** emission `{kind: "delegate"}`, rút lại bằng `"withdraw"`. Để lại bản ghi `delegation` nêu người được uỷ quyền bằng khoá công khai. Bảng người được uỷ quyền được giữ cạnh store ở dạng niêm phong (`rights.sealed`), để khởi động lại không phải đọc cả log.
- **Guardianship:** host khai `guardian` bằng khoá công khai; được ghi ở mỗi lần khởi động.
- **Người được uỷ quyền và Người Giám Hộ phải ký yêu cầu** bằng khoá của mình ([rights.ts](src/runtime/rights.ts), Ed25519). Yêu cầu không phải của họ, bị sửa sau khi ký, hoặc đã cũ quá 5 phút đều bị từ chối.
- **Việc mở là tín hiệu:** nó đi vào loop qua kênh riêng của daemon (`OWN_CHANNEL`), qua cổng gắn tag như mọi thứ đến, và làm quay một cycle kể cả khi giác quan đang ngừng. Nó không đến lần nữa thì không bị coi là vắng mặt.
- **Quyền sửa `[data]` cấp riêng** với quyền đọc. Chỉ sửa được datum store đang có; việc sửa được ghi như một revision có tên người sửa (`by`), và agent gặp nó như một tín hiệu. Sau khi bị sửa, log vẫn dựng lại đúng `[data]`.
- Bộ kiểm đọc từ trace rằng không có hai chìa cùng hiệu lực.

**Chưa làm:** đường truyền cho người đọc ở ngoài tiến trình. Daemon phục vụ việc đọc qua giao diện của chính nó; mang giao diện đó qua socket là việc của deployment.

500 test qua (thêm 10).

---

### 01:34 — feat: store được mã hoá trên đĩa, chìa do host giữ
**Commit:** `2388c20`

Protocol v0.4.0 §9 "The store is closed". Plone chọn mã hoá theo từng bản ghi trước, rồi đo (2026-11-11).

- **Hai tầng chìa** ([cipher.ts](src/store/cipher.ts)), theo dàn ý định dạng vault đã công bố của Cryptomator, mã tự viết bằng `node:crypto`. Chìa của host do host trao một lần lúc requisition (`host.store.key`) và không được ghi ở đâu; nó chỉ bọc chìa dữ liệu của store (AES-KW), lưu trong `store/DIL-KEY.json`.
- **Mỗi bản ghi niêm phong riêng** bằng AES-256-GCM, dưới chìa dẫn xuất (HKDF) cho từng segment của log, từng datum, từng object của kho commit; gắn với vị trí của nó; nén trước nếu nhỏ đi. Dòng log giữ số thứ tự ở dạng rõ, nên việc đọc từ bất kỳ vị trí nào vẫn không phải mở phần nằm trước.
- **`fileKey`** ([key.ts](src/host/key.ts)): cách giữ chìa tham chiếu, một file chỉ chủ đọc được, đặt ngoài store. File bị người khác đọc được thì bị từ chối.
- **Từ chối:** host khai nơi lưu mà không khai chìa; chìa không phải của store này; đọc file của store mà không có chìa (`StoreClosedError`). Công cụ `dil` nhận `--key` cho người giữ bản sao chìa.
- **Đã kiểm:** tìm trong mọi file của một store những gì nó chứa, không thấy gì. Điểm khôi phục của store khác không mở được dưới chìa của store này.

**Số đo** (4.000 cycle, [measure-store.mjs](scripts/measure-store.mjs)):

| | Chưa mã hoá | Đã mã hoá |
|---|---|---|
| `[event]` | 162 MB | 168 MB |
| `commits/` | 89 MB | 18 MB |
| `[data]` | 3,8 MB | 4,5 MB |
| Thời gian chạy | 39 giây | 87 giây |

Nén từng bản ghi gần như bù đúng phần phình do base64, nên `[event]` hầu như không đổi; mức nén 10 lần đo trên cả file thì cách này không đạt được. Thời gian tăng khoảng 12 ms mỗi cycle trong kịch bản này (mỗi cycle khoảng 100 dòng log và một commit). Hai chỗ tốn nhất đã được giảm: chìa dẫn xuất và datum đã mở được giữ sẵn trong bộ nhớ, có giới hạn (`DATA_OPENED_AT_HAND`).

**Còn ở dạng rõ, đã khai trong `STORE_ENCRYPTION`:** bố cục thư mục, tên và kích thước file, số thứ tự bản ghi, id của datum, tên object (hash), `DIL-CLAIM.json`.

README: ví dụ khởi đầu dùng `fileKey` và đọc lại log bằng chìa; đầu ra mẫu được chạy lại (72 bản ghi; 4 pass, 3 partial, 0 fail). 490 test qua (thêm 10).

---

## [Unreleased] — 2026-11-11

### 18:32 — feat: prompt gửi mô hình và câu trả lời được ghi nguyên văn
**Commit:** `8749cd6`

Quyết định của Plone (2026-11-11): mind nghĩ bằng mô hình ngôn ngữ có thể sai vì prompt viết sai, hoặc vì mô hình hiểu sai prompt; chỉ khi đặt hai thứ cạnh nhau mới biết là cái nào.

- Mỗi lần mô hình của mind gửi yêu cầu, cycle đó để lại một bản ghi `exchange` ([resist-event.ts](src/store/resist-event.ts)): địa chỉ và tên mô hình, các message đúng như đã trao cho phần truyền tin, và đúng thứ nhận lại (câu trả lời, hoặc lý do không có).
- Ghi cho cả mô hình trong host lẫn ngoài host. Với mô hình ngoài host, bản ghi nêu kênh ra (`via`), và bộ kiểm đánh trượt log có thứ gửi ra bằng kênh chưa khai.
- Luật dự đoán báo cho driver qua tham số cuối `said`; driver là bên ghi, layer không ghi log ([t5.ts](src/loop/layers/t5.ts), [mind.ts](src/mind/mind.ts), [language.ts](src/mind/language.ts)).
- Định nghĩa "ngoài host" chuyển về [declaration.ts](src/host/declaration.ts), để phần truyền tin của mind và bộ kiểm dùng chung.
- Protocol §9 và đặc tả thêm câu tương ứng.

Câu trả lời của mô hình vì vậy có mặt hai lần trong log: trong bản ghi `exchange`, và trong bản ghi nhập của datum "thought" mà mind viết từ nó. 480 test qua (thêm 4).

---

### 18:29 — feat: log được xét theo luật nó khai; host khai kênh nào tự gửi
**Commit:** `4b43943`

Hai quyết định của Plone (2026-11-11).

- **Bộ kiểm xét mỗi log theo luật log đó khai ở bản ghi đầu** ([checker.ts](src/conformance/checker.ts)). Báo cáo có thêm `law` và một dòng "Law" trong bảng. Log viết trước v0.4.0 không còn bị hạ xuống "partial" ở tiêu chí 6; log khai schema hiện tại thì bị đòi đủ. Đã chạy lại trên một store cũ của dil-arc3 (schema 4): tiêu chí 6 trở lại PASS, tổng 5 pass, 1 partial, 0 fail, 1 n/v. Kết quả nêu trong bài báo ARC Prize vì vậy vẫn tái lập được bằng bản mới.
- **Vắng mặt khi không nợ phản hồi, theo từng kênh.** Host khai `returnsOfItself` cho mỗi kênh ([declaration.ts](src/host/declaration.ts)). Sau một lệnh bị giữ lại, kênh tự gửi vẫn nợ phản hồi, nên sự im lặng của nó vẫn là vắng mặt và thành scar; kênh chỉ đáp lại hành động của agent thì được miễn. Kênh host không khai được coi là kênh đáp lại. Khi mind ngừng thì không kênh nào bị ghi vắng mặt, vì không có gì đang chờ. Khai báo được ghi ở bản ghi đầu của log và ở mỗi lần khởi động lại; dòng ghi vắng mặt nêu kênh; bộ kiểm đọc cả hai.
- Protocol §4, §6.5 và đặc tả §6.3 thêm câu tương ứng.

476 test qua (thêm 2).

---

### 18:00 — feat: ba phần có thể ngừng trong khi loop chạy; host khai kênh ra
**Commit:** `3d3f8cf`

Protocol v0.4.0 §4, §6.5, §9.

**Ba công tắc** (`daemon.setPart`, [daemon.ts](src/runtime/daemon.ts), [cycle.ts](src/loop/cycle.ts)):

- **Giác quan ngừng:** daemon không lấy tín hiệu từ nguồn; loop chờ, không dừng.
- **Effector ngừng:** thứ cycle phát ra cho region được ghi `withheld` và không được trao đi. T2 không nhận "hành động vừa phát" nào để so, và cycle kế tiếp không nợ phản hồi nào.
- **Mind ngừng:** T5 không hỏi luật nào, kể cả luật mặc định `persistence`, nên không có kỳ vọng và không gì ra lệnh phát. Thứ đến vẫn qua cổng, được ghi, và được tích luỹ như thứ đã đến; khi mind chạy lại, số lần lặp đã đếm tiếp.
- **Không nợ phản hồi thì T7 không ghi vắng mặt**, nên agent không học sai rằng region im lặng trong khi chính nó bị giữ tay. Đã thử có đối chứng: cùng kịch bản, chạy đủ thì có scar vắng mặt, effector ngừng thì không.
- Mỗi lần đổi công tắc để lại bản ghi `part`; mỗi cycle-seal ghi phần nào đang ngừng; khởi động lại thì đọc lại từ log, nên phần đã ngừng trước khi host tắt vẫn ngừng khi host lên.
- Bộ kiểm đọc cả ba điều từ trace, ở tiêu chí 3.

**Kênh ra** ([declaration.ts](src/host/declaration.ts), [gate.ts](src/precondition/gate.ts)):

- Host khai `outward`. Cổng có điều kiện mới `OUT`: không khai, hoặc phát được mà không khai kênh tới region, thì không khởi động.
- Khai báo được ghi ở bản ghi đầu của log và ở mỗi lần khởi động lại.
- Emission cho region ghi kênh nó đi (`via`); emission tới store của chính agent thì không. Bộ kiểm đánh trượt log có emission đi bằng kênh chưa khai.
- Phần truyền tin của mind ([endpoint.ts](src/mind/endpoint.ts)) không gửi gì tới mô hình ngoài host nếu endpoint không mang kênh host đã khai. "Ngoài host" là mọi địa chỉ không phải `localhost` hay loopback.

**Chưa làm, cần Plone quyết định:** nội dung mind gửi cho mô hình ngoài host chưa được ghi thành emission. Theo protocol, nội dung chỉ rời store bằng emission và emission nào cũng được ghi; nhưng ghi nguyên văn mỗi prompt sẽ làm `[event]` nặng lên nhiều.

474 test qua (thêm 12).

---

### 17:50 — feat: khởi động lại thì ghi khoảng mù
**Commit:** `e19127d`

Protocol v0.4.0 §9 "The gap". Khi daemon khởi động trên một log đã có bản ghi, thứ đầu tiên nó ghi là bản ghi `gap`: thời điểm của bản ghi cuối trước khi dừng, và thời điểm khởi động ([daemon.ts](src/runtime/daemon.ts), [resist-event.ts](src/store/resist-event.ts)). Bản ghi không nói được có ai đọc store trong lúc đó hay không; nó nói khoảng thời gian agent không thể biết. Lần khởi động đầu tiên không có gì trước nó nên không ghi. 462 test qua (thêm 1).

---

### 17:48 — feat: điểm khôi phục chỉ giữ phần log không có; hết phình bậc hai
**Commit:** `ac5e1c0`

Protocol v0.4.0 §9, và là lời giải cho vấn đề dung lượng Plone nêu ngày 2026-11-09.

- **Điểm khôi phục không chép `[data]` nữa** ([commit.ts](src/runtime/commit.ts)). Nó giữ trạng thái của mọi layer có trạng thái (T1, T3, T4 trước đây bị sót), field và driver; marker nêu vị trí trong log lúc nó được tạo. Khi khôi phục, `[data]` được dựng lại từ log tới vị trí đó.
- **Khôi phục kiểm trước** rằng vị trí marker nêu có trong log này, đúng hash đầu chuỗi marker ghi. Điểm khôi phục tạo trên log khác bị từ chối (đã thử: chép kho commit của store A sang store B rồi khôi phục).
- **Bản ghi `commit` và `recovery`** trong `[event]`: mỗi commit ghi địa chỉ của điểm khôi phục, mỗi lần khôi phục ghi nó quay về đâu. Khi dựng lại, đoạn bị bỏ được hoàn tác đúng như store đã làm, nên sau một lần khôi phục toàn bộ log vẫn dựng lại đúng `[data]`.
- **Số đo** ([scripts/measure-store.mjs](scripts/measure-store.mjs), đưa vào repo như đã hứa): 4.000 cycle, 20 entity.

| | Trước | Sau |
|---|---|---|
| `commits/` ở 4.000 cycle | 6,66 GB | 89 MB |
| Tăng khi số cycle gấp đôi | ×3,96 | ×2,03 |
| Thời gian chạy | 465 giây | 39 giây |
| `[event]` ở 4.000 cycle | 154 MB | 162 MB |

`[event]` nặng thêm khoảng 5% vì bản ghi nhập giờ mang nội dung.

- **Kèm theo:** log trên đĩa đếm số bản ghi từ dòng cuối của chuỗi thay vì đọc cả log mỗi lần mở, và đọc xuôi được từng dòng một (`forward()`), để việc dựng lại không phải nạp cả log vào bộ nhớ.

Chưa làm: chép đầy đủ `[data]` theo kỳ làm mốc (`DATA_COPY_EVERY`, khai là "never"); điểm khôi phục vẫn nằm trong `store/commits/`, chưa mã hoá. 461 test qua (thêm 4).

---

### 17:42 — feat: agent đọc được toàn bộ `[event]`
**Commit:** `e97fcb2`

Protocol v0.4.0 §9: giới hạn là của một lần đọc, không phải của tầm với. Bốn cách đọc của view ([record-view.ts](src/loop/record-view.ts): `recent`, `about`, `scars`, `cycles`) nhận thêm vị trí bắt đầu đọc lùi (`from`), mặc định vẫn là bản ghi mới nhất trước cycle đang đọc. View cho biết `before` và `scan`, nên luật dự đoán lùi dần bằng cách đọc lại từ `from - scan`, về tới bản ghi đầu tiên. Mỗi lần đọc vẫn quét tối đa `RECORD_SCAN` bản ghi và vẫn để lại bản ghi `read-record`; không lần đọc nào bắt đầu sau vị trí log có trước cycle.

Trên đĩa ([event-sink.ts](src/store/event-sink.ts)), đọc từ một vị trí xa không còn phải phân tích mọi thứ nằm giữa vị trí đó và cuối log: segment nằm hoàn toàn sau vị trí thì bỏ qua nhờ dòng đầu, còn trong segment chứa vị trí thì tìm dòng bằng chia đôi (mỗi dòng mở đầu bằng số thứ tự của nó). Đã so với log trong bộ nhớ qua nhiều segment và các dòng dài hơn một khối đọc.

Tôi đã thử thêm một mục "structural" vào tiêu chí 6 của bộ kiểm cho tầm với này, rồi bỏ: tiêu chí 6 được giữ là chỉ đọc từ trace, và có test giữ điều đó. Tầm với được bảo đảm bằng test của mã.

457 test qua (thêm 3).

---

### 16:08 — feat: bản ghi nhập mang nội dung, bản ghi revision mang phần bị sửa; `[data]` dựng lại được từ log
**Commit:** `4dc1e4e`

Phần đầu của protocol v0.4.0 trong mã (Plone giao làm trọn gói, 2026-11-11).

- **Bản ghi `entry`** ([resist-event.ts](src/store/resist-event.ts)): ghi mỗi datum đúng lúc nó vào store, kèm nội dung và digest. Ba đường vào đều ghi: dữ liệu host có sẵn (`prior`, do daemon ghi lúc khởi động), tín hiệu từ region, datum agent viết mới. Nội dung nằm ngay trong bản ghi (`ENTRY_CONTENT`, khai trong [decisions.ts](src/store/decisions.ts)).
- **Bản ghi `revision`** mang từng phần bị sửa: vị trí, trước, sau, và digest của nội dung sau khi sửa ([content-diff.ts](src/store/content-diff.ts)). Chuỗi dài bị sửa một chỗ thì chỉ ghi chỗ đó (`SPLICE_MIN`). Bản ghi trần viết trước v0.4.0 vẫn đọc được.
- **`rebuildData`** ([rebuild.ts](src/store/rebuild.ts)): phát lại entry, revision, chuyển provenance, layer-exit và cycle-seal để dựng lại `[data]` tại bất kỳ vị trí nào của log; revision không khớp hoặc sai digest thì dừng. Trên một lượt chạy thật (đĩa, SQLite, mind có hỏi, viết, sửa, có scar), kết quả trùng từng datum với SQLite ([rebuild.test.ts](src/runtime/rebuild.test.ts)).
- **Bộ kiểm tuân thủ** đọc tiêu chí 6 theo v0.4.0: mọi datum có `entry` trước khi được nhắc tới, không revision nào trần, và toàn bộ `[data]` dựng lại được. Log viết theo schema cũ bị giới hạn ở "partial" cho các mục này, không bị đánh trượt.
- **Claim của store lên `0.4.0`, schema tag lên 6.** Store viết theo `0.3.5` không chạy tiếp được (dừng sạch), vẫn đọc và kiểm được. Lý do: log cũ không có nội dung lúc nhập, nên `[data]` của nó không dựng lại được từ log.
- **Sửa một lỗi có sẵn:** mở lại store, dữ liệu host đã được nhận từ trước bị nhận lại thành `prior` mới, đè lên trạng thái nó đã đạt. Giờ item đã có trong store thì bỏ qua.

454 test qua (thêm 12).

---

### 15:38 — docs: v0.4.0 và v10, đọc qua agent, ba phần có thể ngừng, sao lưu, khôi phục có thông báo và hoãn
**Commit:** `7452bbc`

Phần Plone và Gem chốt qua thảo luận (2026-11-11), ghi vào [DIL-protocol-v0.4.0.md](DIL-protocol-v0.4.0.md) và [DIL-en-v10.md](DIL-en-v10.md); hai văn bản chưa được công bố nên được sửa tại chỗ, không nâng số phiên bản.

- **Khoá và việc đọc.** Store được mã hoá trên đĩa, chìa không rời host, agent đọc trực tiếp. Người ngoài chỉ đọc qua agent, toàn bộ store, có thời hạn, và cần cả quyền (một bản ghi trong `[event]`) lẫn chìa đọc; mỗi lúc chỉ một chìa đọc có hiệu lực. Việc mở đi vào loop như một tín hiệu và được cycle đó ghi lại, nên tag I (để ngỏ ở bản trước) được giải và bị bỏ.
- **Ba phần có thể ngừng** (protocol §6.5, đặc tả §6.3). Giác quan, mind và effector ngừng riêng được trong khi loop vẫn chạy. Lệnh bị giữ lại được ghi là bị giữ lại và không sinh kỳ vọng; mind ngừng thì không có kỳ vọng nào và không luật nào thế chỗ. Chỉ mất điện mới dừng loop, và lần khởi động lại ghi khoảng mù. Ai giữ cả ổ đĩa lẫn bản sao chìa ngoài host thì đọc được lúc đó mà không để lại dấu: giới hạn này được nêu rõ và chỉ thuộc về Người Giám Hộ.
- **Điểm khôi phục và bản sao lưu.** Commit tạo điểm khôi phục, gồm phần trạng thái mà log không giữ; `[data]` được dựng lại từ log. Bản sao lưu (log và các điểm khôi phục) luôn được ghi ra ngoài store, dù có ai giữ chìa hay không, dưới tối đa ba chìa (một của Người Giám Hộ, tối đa hai của người được Uỷ Quyền), và gắn với bản ghi đầu tiên của agent, nơi mang khoá danh tính.
- **Khôi phục.** Vẫn là việc của bên ngoài: lệnh được ký bởi chìa có quyền, nêu căn cứ chỉ vào log, là cách cuối sau phản tư và cách ly, được ghi lại, đoạn bị bỏ được giữ và đánh dấu, và đảo lại được. Khi loop còn chạy thì phải báo trước; agent được hoãn một lần trong thời hạn đã khai, store bị niêm phong trong lúc đó, và không được từ chối.

[AGENTS.md](AGENTS.md) và mục Deferred của [README.md](README.md) sửa theo. 442 test qua.

**Còn lệch:** mã vẫn hiện thực v0.3.9; README liệt kê phần chưa xây. Mục lục của đặc tả có thêm dòng §6.3 không kèm số trang, vì số trang là của bản PDF trước. Bản sao trong `Plones_documents` vẫn là v9 và v0.3.9 (repo khác). Chưa push.

---

### 12:24 — docs: protocol v0.4.0, phần quy phạm của đặc tả v10
**Commit:** `85dbef9`

Plone duyệt bản nháp (2026-11-11). [DIL-protocol-v0.4.0.md](DIL-protocol-v0.4.0.md) (đổi tên từ `DIL-protocol-v0.3.9.md`) chuyển những gì đặc tả v10 nói về store thành yêu cầu. §9 thêm bốn điều khoản: "Whom the store is for"; "The store is closed; it is opened by consent" (khoá do agent giữ, mở toàn phần, chỉ theo ba đường, mỗi lần mở do loop ghi lại); "Rights over the store" (mở chỉ cấp quyền đọc; `[event]` chỉ đọc với mọi người đọc, không ngoại lệ; quyền sửa `[data]` cấp riêng, và người ngoài sửa thì phải có bản ghi); "What leaves the store" (chỉ bằng emission, qua kênh ra host đã khai, kể cả endpoint của mô hình nằm ngoài host). Ba điều khoản viết lại: cổng gắn tag (nội dung lúc vào phải lấy lại được từ bản ghi), revision (ghi phần bị sửa và digest; "bare record" của v0.3.3 bị rút), đọc `[event]` (giới hạn là của một lần đọc, không phải của tầm với). §3, §4 (E4, kênh ra), §8.1, §8.4, §11, §12 (tag B, F, tag I mới), §13 (câu mở đầu, tiêu chí 6) và §14 sửa theo. [AGENTS.md](AGENTS.md), [CONTEXT.md](CONTEXT.md), [README.md](README.md) và [LICENSE](LICENSE) trỏ tới file mới; `AGENTS.md` có thêm một mục tóm tắt luật mới của store, ghi rõ là chưa xây. 442 test qua.

**Để ngỏ, chờ thảo luận (Plone):** commit, snapshot và khôi phục (nguyên văn v0.3.9); tag I.

**Còn lệch:** mã vẫn hiện thực v0.3.9 (mục Deferred của README liệt kê phần chưa xây); claim của store vẫn `0.3.5` và sẽ phải nâng khi định dạng bản ghi revision và bản ghi nhập đổi. Bản sao protocol trong `Plones_documents` vẫn là v0.3.9 (repo khác). Chưa push.

---

### 12:07 — docs: đặc tả v10, store là của agent trước, đóng, và mở khi được cho phép
**Commit:** `b4feddb`

Plone nêu lại ý thiết kế gốc của store (2026-11-11): nó tồn tại để quá khứ được kiểm lại chính xác như nó-là; người đọc chính là agent, người đọc phụ là bên ngoài được mở cho, để giúp chứ không để kiểm soát. Đặc tả, protocol và mã đã lệch khỏi ý đó. Bước đầu, [DIL-en-v10.md](DIL-en-v10.md) (đổi tên từ `DIL-en-v9.md`) sửa §9: thêm "Whom the store is for"; tầm đọc của agent là toàn bộ log; bản ghi revision ghi đúng phần bị sửa (vị trí, trước, sau, digest), và nội dung lúc datum vào store phải lấy lại được từ bản ghi, nên `[event]` không còn "carrying no content" mà là "carries nothing the loop works on"; store đóng mặc định và mở toàn phần theo ba đường (Consent, Delegation, Guardianship), mỗi lần mở để lại dấu trong `[event]`; `[event]` chỉ đọc với mọi người đọc, quyền đọc và quyền sửa `[data]` cấp riêng; nội dung chỉ rời store bằng emission, qua kênh ra host đã khai. E4 (§3), §8.1, §8.5, §10 (tag F, tag I mới) và §12.3 sửa theo. [LICENSE](LICENSE) và [README.md](README.md) trỏ tới file mới; mục Deferred của README liệt kê những gì chưa được xây.

**Để ngỏ, chờ thảo luận (Plone):** khôi phục và nơi đặt snapshot (§9, giữ nguyên văn v9); dấu vết của một lần mở khi loop không chạy, và "không chạy" là dừng hẳn hay dừng một phần (tag I).

**Còn lệch:** protocol vẫn là v0.3.9, dẫn xuất từ v9, và mã chưa đổi; `AGENTS.md`, `CONTEXT.md` còn trích "DIL-en-v9" như đặc tả cha của protocol đó. Bản sao đặc tả và `DIL.pdf` trong `Plones_documents` vẫn là v9 (repo khác). Chưa push (lệnh hoãn 2026-11-07).

---

## [Unreleased] — 2026-11-07

### 19:47 — chore: đặc tả và protocol giữ CC BY 4.0
**Commit:** `622e662`

Plone duyệt (2026-11-07). `DIL-en-v9.md` và `DIL-protocol-v0.3.9.md` trùng từng byte với bản trong `Plones_documents`, nơi chúng theo CC BY 4.0, nên [LICENSE](LICENSE) ghi ngoại lệ cho hai file này, cho `figures/` (chỉ `DIL-en-v9.md` dùng) và cho các phiên bản sau của chúng, vì file protocol đổi tên ở mỗi phiên bản. PolyForm Noncommercial phủ phần còn lại của repo, văn bản giấy phép không đổi. [README.md](README.md) nói cùng điều đó.

**Chưa push, theo quyết định của Plone (2026-11-07):** các commit đổi giấy phép chỉ được đưa lên sau khi có kết quả ARC Prize 2026 (2026-12-04), để tránh rủi ro với §3.6.c.

---

### 19:41 — chore: đổi giấy phép sang PolyForm Noncommercial 1.0.0
**Commit:** `1f363da`

Plone yêu cầu đổi giấy phép của repo từ MIT-0 sang PolyForm Noncommercial 1.0.0. [LICENSE](LICENSE) là văn bản chính thức, giữ nguyên từng byte (lấy từ `polyformproject/polyform-licenses` thẻ `1.0.0`, khớp bản của SPDX theo từng từ), thêm ở đầu dòng `Required Notice` ghi "Huỳnh Mai Phúc (Plone Mraz)". [package.json](package.json), [CITATION.cff](CITATION.cff) và khối BibTeX trong [README.md](README.md) dùng định danh SPDX `PolyForm-Noncommercial-1.0.0`, có trong schema CFF 1.2.0. Danh sách định danh của Hugging Face không có giấy phép này, nên dataset card ghi `license: other` kèm `license_name` và `license_link`. README nói rõ các bản đã công bố tới `f0cefab`, kể cả bản chụp của DOI (`38af037`), được phát hành theo MIT-0 và vẫn theo điều khoản đó. `tsc --noEmit` sạch, 442 test qua.

**Còn lệch:** chưa push, nên GitHub và Hugging Face vẫn ghi MIT-0. Lý do chọn MIT-0 ở mục 2026-09-22 (luật ARC Prize 2026) cần được Plone cân nhắc trước khi push, vì kết quả cuộc thi công bố ngày 2026-12-04. Dòng giấy phép trong `Plone's documents/markdowns/CV_HuynhMaiPhuc.md` thuộc repo khác và chưa sửa.

---

## [Unreleased] — 2026-11-05

### 10:42 — docs: tên thật không còn là dữ liệu cá nhân
**Commit:** `0af3360`

Mục chống rò rỉ thông tin trong `CLAUDE.md` bỏ tên thật khỏi danh sách dữ liệu cá nhân (Plone, 2026-11-05): "Huỳnh Mai Phúc (Plone Mraz)" đã công khai, và được đứng ở bất cứ đâu, kể cả commit message và changelog. Ngoại lệ cũ, chỉ cho tên thật ở chỗ Plone ký tên tác giả, không còn cần nên được bỏ. Các mục còn lại của danh sách giữ nguyên.

---

### 09:51 — chore: metadata trích dẫn ghi DOI `10.57967/hf/11446`
**Commit:** `7fe2da6`

[CITATION.cff](CITATION.cff) và khối BibTeX trong README giờ ghi DOI `10.57967/hf/11446` (DataCite: version `38af037`), thay cho `10.57967/hf/11268` (version `1aba031`). Plone tạo DOI mới này để bản ghi DataCite mang tên tác giả như `CITATION.cff` ghi: mọi DOI trước của dataset chỉ ghi "Plone Mraz", vì hộp thoại tạo DOI của Hugging Face lấy tên từ thẻ tác giả, không từ hồ sơ. Ở `38af037`, `package.json` vẫn ghi `0.2.0` và protocol vẫn là v0.3.9, nên ghi chú của BibTeX chỉ đổi commit. Bản ghi vẫn chưa có ORCID (`nameIdentifiers` trống): hộp thoại không có trường đó. `DIL-en-v9.md` trích RSIL bằng DOI mới của Plone's documents, `10.57967/hf/11444` (thay `10.57967/hf/11396`), như bản gốc.

---

## [Unreleased] — 2026-11-04

### 18:43 — docs: Markdown không ngắt dòng cứng
**Commit:** `42fd7f1`

Plone yêu cầu (2026-11-04) mọi file Markdown trong workspace không ngắt dòng cứng: mỗi đoạn văn, mỗi mục danh sách và mỗi đoạn trích nằm trên một dòng. Đọc file thô trong cửa sổ hẹp, ngắt dòng cứng chồng lên ngắt dòng của cửa sổ và cắt chữ ở hai chỗ. `README.md`, `CLAUDE.md` và `CHANGELOG.md` đã được gỡ ngắt bằng `scripts/md-unwrap.py` của workspace. Script chỉ giữ một file khi HTML render ra (markdown-it, CommonMark) giống hệt bản cũ, nên nội dung không đổi. `DIL-en-v9.md` và `DIL-protocol-v0.3.9.md` vốn không ngắt dòng cứng, và vẫn trùng từng byte với bản gốc.

---

### 17:04 — chore: metadata trích dẫn ghi DOI `10.57967/hf/11268`
**Commit:** `267e60a`

[CITATION.cff](CITATION.cff) và khối BibTeX trong README giờ ghi DOI `10.57967/hf/11268` (DataCite: version `1aba031`), thay cho `10.57967/hf/11267` (version `9a2b8fa`), để paper của dil-arc3, CITATION.cff và README cùng trỏ một DOI (Plone, 2026-11-04). Lý do chọn bản này: metadata ghi version `0.2.0`, mà số đó chỉ có từ `b2d1927`; tại `9a2b8fa`, `package.json` vẫn ghi `0.1.0`. Hai snapshot chỉ khác nhau ở metadata (CHANGELOG, CITATION.cff, README, package.json), còn code và protocol thì như nhau. Cả hai DOI vẫn findable. `cffconvert --validate` qua. Chỉ sửa metadata.

---

### 09:30 — docs: mục Companion specification của DIL-en-v9, như bản gốc
**Commit:** `cd245b8`

`DIL-en-v9.md` có thêm mục cuối "Companion specification" của bản gốc trong Plone's documents (Plone, 2026-11-04): DIL là bản đối ứng thông tin của RSIL, trích RSIL kèm DOI `10.57967/hf/11396`, và nêu hai chỗ khác nhau giữa hai đặc tả (`AgencyTag`; phạm vi nền tảng), đối xứng với mục cùng tên trong RSIL. Bản này giờ trùng từng byte với bản gốc. Phần đặc tả trước đó không đổi.

---

### 08:39 — docs: README theo đúng code — số test, output mẫu của Quick start, `FIELD_CARRY`
**Commit:** `4e6a24f`

Plone chỉ ra ba chỗ README lệch với code, và cả ba đều đúng (Plone, 2026-11-04). Số test: README ghi 440 từ `c258f43`; `600d1e3` thêm hai test và mục 13:28 ngày 25/10 ghi 442, nhưng README không sửa theo. `npm test` hôm nay: 442 test, 0 fail. Output mẫu của Quick start: không chỉ `schema=3` (code là `SCHEMA_VERSION = 5`) mà cả đoạn đã cũ — chạy lại đúng đoạn code đó ra 69 bản ghi chứ không phải 45, mỗi tầng có thêm dòng `layer-exit` của signal, crystallization ở `#17`, scar nằm trên dữ liệu `domain:region` và bản ghi `domain:cycle` là `cycle-seal`; dòng `prior→running` của mẫu cũ không có trong một store mới. Đoạn mẫu giờ trích từ lần chạy đó, chỉ đồng hồ là thay bằng `10:00:00`. Phần Loop decisions ghi "convex blend (no inertia constant)", trong khi `FIELD_CARRY` có từ `42ee977` (19/10); giờ ghi "convex blend, with the field before carried by `FIELD_CARRY` (0 by default: none)". Hành vi không đổi. Chỉ docs.

---

## [Unreleased] — 2026-11-03

### 19:32 — docs: hai hình của DIL-en-v9, như bản gốc
**Commit:** `796b210`

`DIL-en-v9.md` có thêm hai hình của bản gốc trong Plone's documents (Plone, 2026-11-03): Hình 1, vòng lặp chuẩn (§6), và Hình 2, tám tầng thành một vòng khép kín (§7.2), mỗi hình kèm chú thích; hai file SVG nằm trong `figures/`. Bản này giờ trùng từng byte với bản gốc. Nội dung đặc tả không đổi.

---

### 16:59 — docs: dòng tác giả của DIL-en-v9 ghi tên thật và liên kết ORCID
**Commit:** `7fc0489`

Dòng tác giả của `DIL-en-v9.md` đổi từ "Plone Mraz" thành "Huỳnh Mai Phúc (Plone Mraz)", và dòng ORCID có liên kết tới orcid.org, như bản gốc trong Plone's documents (Plone, 2026-11-03). Nội dung đặc tả không đổi.

---

### 13:05 — docs: dòng tác giả của protocol ghi tên thật và ORCID
**Commit:** `b6aac26`

Dòng `Author:` của `DIL-protocol-v0.3.9.md` đổi từ "Plone Mraz" thành "Huỳnh Mai Phúc (Plone Mraz)", và có thêm dòng `ORCID:`. Plone (2026-11-03) chọn bản trong Plone's documents làm bản gốc của protocol; mọi bản khác chép theo bản đó. Nội dung chuẩn không đổi.

---

## [Unreleased] — 2026-10-27

### 00:04 — docs: tên thật của chủ repo được phép ở chỗ anh ký tên tác giả
**Commit:** `dfc7599`

Quy định outbound trong [CLAUDE.md](CLAUDE.md) cấm công khai tên thật ngoài Plone Mraz, kể cả trong trường tác giả của file, trong khi [CITATION.cff](CITATION.cff) và khối BibTeX trong README từ lâu đã ghi `Huynh, Mai Phuc` kèm ORCID. Plone (2026-10-26): tên thật không có vấn đề gì; duyệt sửa 2026-10-27. Quy định giờ nói: "Huỳnh Mai Phúc (Plone Mraz)", kèm nơi làm việc và ORCID, được đứng trong metadata trích dẫn (`CITATION.cff`, BibTeX, bản ghi DOI) và dòng hay trường tác giả của một văn bản. Phần còn lại giữ nguyên. Cùng câu với dil-arc3. Chỉ docs.

---

## [Unreleased] — 2026-10-26

### 23:43 — chore: metadata trích dẫn lên version 0.2.0, kèm DOI Hugging Face của bản v0.3.9
**Commit:** `b2d1927`

Metadata trích dẫn vẫn ghi `version 0.1.0`, `date-released 2026-08-04`, từ lúc protocol còn v0.3.2. Bản mirror Hugging Face `plonemraz/dil-core` được đồng bộ lại với GitHub tại `9a2b8fa` (commit tổng hợp `bfcdb5e` chỉ có bên HF được thay; nội dung của nó trùng `fec5e7e`, trừ `AGENTS.md` xuống dòng CRLF), và Plone tạo DOI mới cho bản đó: `10.57967/hf/11267` (DataCite: version `9a2b8fa`). DOI cũ `10.57967/hf/10230` vẫn chỉ `95d590c` (`v0.1.1`). [package.json](package.json), [CITATION.cff](CITATION.cff) và khối BibTeX trong README giờ ghi version `0.2.0`, ngày 2026-10-26, và DOI mới — nói rõ nó là snapshot tại `9a2b8fa` (protocol v0.3.9), không phải tại chính commit này. Số version 0.2.0 là chọn, không có tag. `cffconvert --validate` qua. Chỉ metadata.

---

## [Unreleased] — 2026-10-25

### 13:28 — feat: view của bản ghi đọc theo từng cycle (`cycles`), và đọc ngược chỉ tới đâu người đọc cần
**Commit:** `600d1e3`

Plone giữ cách mind của dil-arc3 đọc các bước gần đây từ lịch sử của nó, nên cần dấu niêm của các cycle gần nhất — mỗi cycle nhận gì, phát gì, ghi gì — mà không phải đọc mọi dòng ở giữa. `RecordView` có thêm `cycles(purpose, limit)`; mỗi dấu niêm trả về là một bản ghi đã đọc như mọi bản ghi khác. View giờ đọc qua `iterBack`, cách đọc ngược từng bản ghi của một log đọc được: log bền chỉ giải mã tới đâu người đọc cần, nên một lần đọc tìm thấy điều nó cần ở gần cuối không còn giải mã cả phần quét. Hai test; 442 test qua.

---

### 09:19 — fix: checker đọc "trước cycle" theo vị trí trong chuỗi, không theo số cycle
**Commit:** `6388158`

Hai claim v0.3.9 của tiêu chí 6 coi một bản ghi là có trước một cycle khi số cycle của chính nó nhỏ hơn. Một store mang bản ghi của lượt chạy trước — scar của cycle 7 đứng trước cycle 0 của lượt này — vì thế bị đánh fail dù log đã có bản ghi đó trước lần đọc. Những gì log có trước một cycle là những gì đứng trước bản ghi đầu tiên của cycle đó trong chuỗi, và checker giờ đọc đúng như vậy. Tìm ra khi port sang dil-arc3; test cấp cycle giờ chạy checker trên một store như thế. 440 test qua.

---

### 09:07 — feat: đọc bản ghi — rule đọc `[event]` qua một view mở ở mọi cycle, mỗi lần đọc có bản ghi (protocol v0.3.9)
**Commit:** `c258f43`

Plone: đọc event-log là một liên kết mở, không phải công tắc. Trước đây cách đọc `[event]` duy nhất là recollection — một predict rule host phải tự wire qua `Cycle({ recollection })`, không khai thì tắt. Giờ driver đưa rule của T5 một `RecordView` ở mọi cycle, không cần khai gì: `recent`, `about(datum)`, `scars(nguồn)`, từ mới đến cũ, chỉ thấy những gì log có trước cycle đang đọc, mỗi lần đọc quét lùi tối đa `RECORD_SCAN = 4096` bản ghi (tag B, khai trong manifest). Mỗi lần đọc để lại một dòng `read-record` cho mỗi mục đích, nêu bản ghi theo `seq`, không mang nội dung (tag schema lên 5). Điều agent học được từ bản ghi thì nó ghi vào `[data]`, nêu bản ghi đã đọc trong `builtFrom` dưới dạng `event:<seq>`; driver từ chối bản ghi mà log chưa có trước cycle đó. Log bền đọc ngược từ cuối segment mới nhất, từng khối, nên một lần đọc chỉ tốn đúng phần nó quét, không bao giờ cả log. Tiêu chí 6 của checker kiểm mọi bản ghi được đọc, và mọi bản ghi được dùng để dựng datum, đều có trong log trước cycle đó.

Recollection còn lại như một luật dựng trên view: `recall()` trả về cái region đã cho lần trước, do datum đã va chạm khi đó giữ (`heldBy`), nên driver chuyển nó `scar → running` và scar lại khi lệch, như mọi datum được giữ; tùy chọn `recollection` của Cycle và `drain` của nó bỏ đi. Protocol v0.3.9: §6.3 T5, §9 "Reading the record", `built_from` nêu được bản ghi, kênh của §10, tag B ở §12, tiêu chí 6 của §13; spec không đổi; claim vẫn 0.3.5. Thêm `read-record.test.ts` (đọc theo seq, checker, log bền đọc ngược qua nhiều segment) và các test của liên kết mở; hai file test của recollection viết lại trên view. 440 test qua.

---

### 08:35 — docs: `[data]` được sửa khi vòng lặp chạy, là trí nhớ của agent — không phải "overwritten each cycle"
**Commit:** `4001f3b`

Tìm thấy trên đường làm v0.3.8: ba chú thích (`data-store.ts` ×2, `sqlite-data-store.test.ts`) còn nói `[data]` bị ghi đè mỗi cycle — cách đọc mà v0.3.6 đã sửa — và `data-store.ts` gọi nó là "the loop's working memory". Giờ nói `[data]` được sửa khi vòng lặp chạy, và là trí nhớ của agent. Chỉ là chú thích; 429 test qua.

---

### 08:30 — docs: protocol v0.3.8 và spec v9 — toàn bộ store là lịch sử của agent, `[data]` là trí nhớ của nó
**Commit:** `d95120d`

Plone đính chính một lỗi diễn đạt: v0.3.6 gọi toàn bộ store là trí nhớ của agent. Nói cho chính xác, toàn bộ store — `[data]` và `[event]` — là lịch sử của agent. `[data]` là trí nhớ của nó: điều nó đã học và làm việc trên đó, sửa được. `[event]` là bản ghi những gì đã xảy ra với nó, chỉ được ghi thêm và đọc: agent đọc được nó, và điều nó học được từ đó nằm trong `[data]`; nó không bao giờ làm việc trực tiếp trên `[event]` như trên `[data]`. Theo cách 1 Plone chọn (lên version, như v0.3.6 từng lên version chỉ vì diễn đạt): `DIL-protocol-v0.3.7.md` → `DIL-protocol-v0.3.8.md` (dòng Changes-in-v0.3.8; §1, §9 sửa; *Reading memory* vẫn là đọc `[data]`), `DIL-en-v8.md` → `DIL-en-v9.md` (§ store; "memory-with-scars" thành "history with scars"). Dòng Changes-in-v0.3.6 giữ nguyên như đã viết. Không đổi yêu cầu nào với implementation; claim của store vẫn 0.3.5. README, AGENTS, CONTEXT trỏ tới file mới; đoạn README vừa thêm sáng nay giờ đặt ranh giới *trong lịch sử*, và sửa luôn "it may only add to it" — agent không ghi vào `[event]`, vòng lặp ghi. Chú thích trong code gọi store hay log là trí nhớ giờ nói lịch sử hay bản ghi (`recollection.ts`, `t5.ts`, `decisions.ts`, `event-log.ts`, `resist-event.ts`, một thông điệp test); hai chỗ còn trích những cách đọc v0.3.6 đã sửa (activity record giữ ngoài "the agent's memory", `[data]` "overwritten each cycle") giờ nói đúng như giao thức. Các chú thích ghi "v0.3.7 §9" nơi đọc trí nhớ ra đời thì giữ. 429 test qua.

---

### 07:55 — docs: vì sao `[event]` chỉ được ghi thêm — agent không được viết lại quá khứ để chứng minh mình đúng
**Commit:** `df017ef`

Plone duyệt. Mục "The `[data]` / `[event]` store" của README mở đầu bằng bốn đoạn nói *lý do* của cơ chế đã mô tả bên dưới: agent có thể sai về quá khứ, nhưng không được viết lại quá khứ để chứng minh mình đúng. Ranh giới nằm *trong* trí nhớ của agent: điều nó đã học (`[data]`) thì sửa được, điều đã xảy ra với nó (`[event]`) thì chỉ được ghi thêm. Hash chain không làm việc viết lại thành bất khả, mà làm nó lộ ra với ai kiểm chuỗi theo một đầu chuỗi công bố ngoài tầm với của agent (đúng giới hạn README đã tự khai). Đoạn cuối so với lịch sử loài người: bản ghi này không thoát khỏi thiên kiến, nhưng thiên kiến của nó khác loại — ghi ngay lúc xảy ra, theo luật công bố trước lượt chạy, giữ mọi thất bại như mọi thành công, tách lời agent tự nói khỏi cái thế giới trả về, và không đổi giữa người đọc này với người đọc khác. Chỉ là tài liệu.

---

### 07:30 — docs: effector của host, không phải "body", thực hiện những gì T5 test
**Commit:** `7088e62`

Plone chốt thuật ngữ cho các dự án dùng DIL: phần nhận vào và thực thi là host, gồm cơ quan cảm giác và effector (thuật ngữ sinh lý: cơ quan thi hành đáp ứng); không dùng "body". Ba chú thích ở `loop/cycle.ts`, `loop/layers/t5.ts` và `loop/test-emission.test.ts` giờ nói dil-core không có effector nào để thực hiện lệnh; host nào có thì làm. Các chữ "body" còn lại là phần thân của một yêu cầu HTTP hay của một bản ghi, nghĩa khác; câu CONTEXT.md trích nguyên văn spec §4 ("the agent's 'body' is the block of state…") giữ nguyên. 429 test qua.

---

## [Unreleased] — 2026-10-21

### 12:02 — docs: năm chú thích thôi gọi là deferred hay provisional những gì đã xây
**Commit:** `90518dc`

Plone duyệt, sau một lượt rà các giới hạn còn mở. `event-sink.ts` và `event-log.ts` còn ghi commit/snapshot §9 và commit marker "remains deferred" — đã có (`runtime/commit.ts`); `resist-event.ts` còn gọi `ContextAnchor` là "PROVISIONAL… lands with the loop (stage 4)" — vòng lặp đã có, anchor mang đúng `ModField.params`; `loop/decisions.ts` còn ghi nguồn Mode-B sống "deferred to stage 5" — stage 5 đã có, nguồn sống là việc của deployment; `invariants/types.ts` còn hứa "will be reconciled when the loop lands" — vòng lặp lấy `LayerIndex` từ đó, kiểu hẹp là có chủ ý. Chỉ là chú thích.

---

### 12:02 — fix: expectation của language mind được thought sinh ra nó giữ, khi id của thought đã về
**Commit:** `43824af`

Plone duyệt (giới hạn README tự khai: "a language model's expectation is not yet tied to the datum it wrote"). Mỗi thought được giữ kèm một handle (`Write.handle`); khi bản ghi dội về từ store ở cycle sau, mind nhận ra nó theo payload và báo id cho model (`Model.acknowledge`). Từ đó `languageModel.expect` trả `heldBy: [id của thought]`, nên expectation sai thì chính thought cũng bị scar, với bản ghi riêng (v0.3.5); trước khi id về, nó không giữ datum nào. Một test: thought chờ đợi "rain", id về, "sun" tới — thought ở `scar` và có bản ghi scar; trên code cũ, test hỏng. 429 test, 0 lỗi; README còn một giới hạn của mind (một giá trị mỗi entity) và ghi số mới.

---

### 11:50 — fix: mismatch trên datum mà truy vấn gọi lại thì scar chính datum đó, không phải cycle datum
**Commit:** `6c14499`

Plone duyệt (điểm mở của dil-arc3, "open in dil-core too"). Trước đây mọi va chạm trên kênh store đều để cycle datum đứng thay: `returnOf` chỉ biết datum của lần quay về từ region. Giờ cái một truy vấn gọi lại là một datum được giữ: expectation sai trên nó thì sai trên chính datum đó, datum đó chuyển `running → scar` và bản ghi scar gọi tên nó — như một scar được gọi lại là datum mà bản ghi của nó gọi tên. Bản ghi của chính agent dội về vẫn để cycle datum đứng thay: đó là hành động của chính nó. Phía expectation vẫn chỉ bị scar khi so với cái region trả về, như trước. Một test: rule chờ đợi ở datum gọi lại một điều khác với điều nó giữ — scar gọi tên datum đó, datum đi `prior → running → scar`, cycle datum không đi tới scar, §13.6 không fail; trên code cũ, test hỏng. 428 test, 0 lỗi; README ghi số mới.

---

### 11:16 — fix: tính đơn điệu của §13.4 đọc scar theo cycle nó xảy ra, không theo dấu của datum
**Commit:** `cac2b40`

Plone duyệt, sau khi dil-arc3 thấy mọi store của nó ra §13.4 "cycle-marks not monotonic — either a recovery fork re-entered earlier cycles … or accrual is suspect" dù không có fork hay reload nào. Phép kiểm đi qua các bản ghi scar và cycle seal theo thứ tự log và đòi `cycleMark` không giảm, nhưng `cycleMark` của một scar là dấu của datum — cycle nó vào store — chứ không phải cycle nó bị scar. Từ v0.3.5, mọi datum mà một expectation dựa vào (`held_by`) bị scar khi expectation sai, nhiều cycle sau khi nó vào: một hypothesis ghi ở cycle 4, scar ở cycle 10, đọc thành một bước lùi. Giờ scar được đọc theo `anchor.cycle` (cycle va chạm), seal theo cycle của nó; và thêm điều kiện chặt hơn: dấu của datum không được ở sau anchor của scar (không datum nào bị scar trước khi nó vào). Ba test hồi quy: scar `held_by` của datum cũ không còn là bước lùi; cycle thật sự lùi (fork) vẫn partial; scar ghi datum có dấu sau va chạm vẫn partial. Trên code cũ, hai trong ba hỏng. 427 test, 0 lỗi; README ghi số mới. Phán định §13.4 vẫn là partial: self-continuity chỉ bên thứ ba mới nói được.

---

## [Unreleased] — 2026-10-19

### 21:30 — fix: tích luỹ INV-5 chỉ đạt khi recurrence kéo confidence lên
**Commit:** `817bf75`

Plone duyệt, sau khi một bản kiểm cho thấy bộ đo có thể cho PASS sai: `measureAccumulation` (`src/conformance/checker.ts`) đánh dấu đạt khi chuỗi confidence của một thực thể có một giá trị dưới 1 và một giá trị bằng 1, bất kể thứ tự và bất kể recurrence. Ba chuỗi sai đều đạt: r = 1, 1 với c = 0,5 → 1; r đứng ở 3 với c 0,2 → 0,6 → 1; và c rơi từ 1 xuống 0,5 khi r tăng 1 → 2 (phép kiểm cũ "r tăng thì c phải tăng" chỉ xét khi chưa bão hoà). Code trái với chính docstring của nó.

Confidence là hàm của số lần tích luỹ, đơn điệu tới khi bão hoà ở 1 (T5), nên giờ trong chuỗi của một thực thể: **fail** khi recurrence giảm; khi confidence đổi mà recurrence đứng yên; khi confidence giảm ở bất kỳ mức nào, kể cả từ bão hoà, trong lúc recurrence tăng; hoặc khi recurrence tăng lúc chưa bão hoà mà confidence không tăng. **Pass** chỉ khi có một lần đọc dưới bão hoà và một lần sau đó đạt bão hoà với recurrence lớn hơn. Còn lại là partial.

Năm test hồi quy: confidence tăng khi recurrence đứng yên; confidence rơi từ bão hoà; recurrence bị đặt lại; ramp thật và chuỗi bão hoà từ đầu; nhiều thực thể có lịch sử khác nhau (một ramp thật cộng một thực thể chưa bão hoà thì đạt, một ramp thật không che được lỗi của thực thể khác). Trên code cũ, ba trong năm hỏng. 424 test, 0 lỗi; README ghi số mới.

---

### 08:35 — docs: số test trong README sau năm việc của hàng chờ
**Commit:** `7f7d325`

README ghi 419 test (trước là 413, ghi ở commit đọc trí nhớ, trước hai việc sau).

---

### 08:35 — feat: FIELD_CARRY, trường GLOB-MOD có quán tính khai báo
**Commit:** `42ee977`

Theo hàng chờ (Plone, 2026-10-18; duyệt 2026-10-19): hằng số DECIDE@IMPL `FIELD_CARRY`, mặc định 0 — giữ đúng luật cũ, mỗi trục có phiếu là trung bình phiếu của riêng chu kỳ đó. Host khai báo một carry trong [0, 1) (`createGlobMod(initial, cycle, carry)`) thì giá trị mới = carry·trước + (1 − carry)·trung bình phiếu: vẫn là tổ hợp lồi, nên trường không thể tự khuếch đại và luôn nằm trong khoảng của giá trị khởi tạo và các phiếu — lý do trước đây không có quán tính (sợ mất bảo đảm này, và không bịa hằng số) được giữ: giá trị khác 0 là của host, khai báo từ số đo. dil-arc3 khai báo 0.95. Hàng chờ trong CLAUDE.md giờ trống. 419 test qua (3 mới).

---

### 08:33 — fix: phiếu alertness không đếm tiếng vọng của chính agent
**Commit:** `be73ad7`

Theo hàng chờ (Plone, 2026-10-11; duyệt 2026-10-19): làm thành luật, không để host khai báo. T5 bỏ phiếu bằng mức lệch của những gì region và các Other trả về; những gì quay về trên kênh riêng của store (`STORE_CHANNEL`: dữ liệu agent tự ghi, câu trả lời của bộ nhớ) luôn khớp nên không được đếm, và nếu chỉ có chúng thì T5 không bỏ phiếu. T2 bỏ khỏi phiếu những thay đổi là tiếng vọng của store (truy vấn được trả lời, bản ghi quay về) — vẫn gắn `SELF_WRITTEN` như cũ. Luật dựa trên kênh store, vốn là kênh nội bộ của DIL (§6.4), thay vì phân loại `SELF_WRITTEN` của T2, vì phiếu của T5 tính trên unit chứ không trên thay đổi. Ở dil-arc3 phiếu từng đứng ở 0.11 trong khi riêng các kênh của region cho 0.26. 416 test qua (3 mới).

---

### 08:30 — feat: đọc trí nhớ — T5 đọc `[data]` qua view của chu kỳ, mỗi lần đọc có bản ghi (protocol v0.3.7)
**Commit:** `d472e53`

Theo hàng chờ (Plone, 2026-10-05; duyệt 2026-10-19), port từ dil-arc3: predict rule nhận tham số thứ chín, `StoreView` — `read(datum, purpose)` trả về một datum như `[data]` đang giữ, ngay trong chu kỳ, không qua truy vấn và không chạy lại qua các tầng; datum vào trong chính chu kỳ đang đọc không được trả về (chỉ trí nhớ); `idOf` cho biết datum một unit đến từ đâu. Mỗi chu kỳ để lại một dòng `read` cho mỗi mục đích (id, không nội dung), nên tag schema lên 4; checker (C6) kiểm mỗi datum được đọc đã vào trước chu kỳ đọc nó. Văn bản protocol nâng lên v0.3.7 (§6.3 T5, §9 *Reading memory*, §13); claim của store giữ 0.3.5 để store cũ vẫn mở lại được. 413 test qua (4 mới).

---

### 08:21 — feat: SYNC_CADENCE, đồng bộ đĩa mỗi bản ghi hoặc mỗi chu kỳ
**Commit:** `c6b8f30`

Theo hàng chờ (Plone, 2026-10-04), port từ dil-arc3: hằng số DECIDE@IMPL tag F `SYNC_CADENCE`, mặc định `"record"` (đồng bộ từng bản ghi như trước). Host khai báo `"cycle"` (`createDaemon({ syncCadence: "cycle" })`) thì mỗi bản ghi `[event]` vẫn được ghi vào file ngay khi tới, log vẫn chỉ-thêm và nối chuỗi hash, còn các lần ghi `[data]` gom vào một transaction; cả hai được đồng bộ khi chu kỳ khép và trước mọi commit marker. Ở dil-arc3 các lần đồng bộ từng bản ghi chiếm khoảng 60% thời gian chạy. 409 test qua (4 mới).

---

### 08:17 — docs: chú thích trong code theo protocol v0.3.6
**Commit:** `2a8ca1f`

Theo hàng chờ (Plone, 2026-10-04): chú thích được port ngược từ dil-arc3. `recollection.ts` nói log là trí nhớ, đọc lại như một Other trong Mode-A, không phải agent tự gặp chính mình, và vẫn không được tuyên bố tính liên tục của self (§7); bản ghi hoạt động là vết, không phải trải nghiệm, không bao giờ thành sẹo; nội dung một datum đã sửa nằm trong `[data]`, snapshot của commit để khôi phục chứ không để đọc (v0.3.6 §9). Chỉ sửa chú thích; 405 test qua.

---

## [Unreleased] — 2026-10-18

### docs: hàng chờ cho trường GLOB-MOD không có quán tính

Plone chỉ đạo ghi vào hàng chờ: `blend` (`src/loop/glob-mod.ts`) đặt mỗi trục có phiếu bằng trung bình có trọng số của riêng các phiếu trong chu kỳ đó; giá trị trước chỉ được giữ cho trục không có phiếu nào, và mọi tầng bỏ phiếu với trọng số 1. Vì vậy trường chỉ là phiếu của chu kỳ hiện tại, không mang gì từ các chu kỳ trước: đặt trường khác đi lúc đầu chỉ có tác dụng một chu kỳ, và hai loop chỉ có trường khác nhau khi những gì chúng gặp trong chu kỳ đó khác nhau. Ở dil-arc3, các trục đứng trong dải hẹp (trust 0.7–0.87, alertness 0.04–0.3, exploration 0.03–0.4) trên mười một game, và hai cá thể có trust khác nhau (trung bình 0.810 và 0.818) chọn giống hệt nhau ở cả 599 bước. INV-7 đòi đóng góp được trộn, không bao giờ last-write-wins, và §8.4 đòi store nghiêng lại theo khối lượng và theo thời gian dài: cho trường trước tham gia lần trộn như một đóng góp có trọng số khai báo sẽ mang lịch sử của loop vào khí chất của nó. Cần quyết ở đây có nên không, và bao nhiêu (một hằng số khai báo theo §12). dil-arc3 sẽ thử nó như một deviation có khai báo, mặc định như ở đây.

---

## [Unreleased] — 2026-10-11

### 16:46 — docs: email của chủ sở hữu không còn trong danh sách dữ liệu cá nhân không được công bố
**Commit:** `1c15a35`

Plone quyết định: email của anh không thuộc dữ liệu cá nhân bị cấm công bố, như trường tác giả của các commit vẫn mang nó. Quy tắc công bố trong CLAUDE.md đã sửa theo.

---

### 15:58 — docs: hàng chờ cho phiếu alertness của T5, bị chính các bản ghi của agent dội về làm loãng
**Commit:** `11bc720`

Plone chỉ đạo ghi vào hàng chờ: T5 bỏ phiếu `alertness` bằng trung bình sai số dự đoán trên mọi thực thể trong chu kỳ, gồm cả dữ liệu agent tự ghi rồi quay về và những gì bộ nhớ trả lời — vốn trả về đúng như đã ghi nên không bao giờ lệch. Ở dil-arc3 (tn36, 600 chu kỳ), mỗi chu kỳ có khoảng 7 bản đọc, chỉ 3 từ region và Other; phiếu trung bình 0.11 trong khi riêng 3 kênh ấy là 0.26, nên alertness của trường đứng ở khoảng 0.1–0.2 dù khung hình va chạm hàng trăm lần. dil-arc3 cho host khai báo những gì có thể làm loop cảnh giác (`create_t5(alerted_by=…)`, DEVIATION 8, mặc định như ở đây); alertness tăng lên (trung bình 0.09–0.22, đỉnh 0.32–0.58). Cần quyết ở đây: phiếu nên bỏ dữ liệu tự ghi như một luật, hay theo khai báo của host. Phiếu của T2 cũng đếm những bản dội về đó; chưa sửa ở dil-arc3.

---

## [Unreleased] — 2026-10-05

### 07:30 — docs: hàng chờ cho việc mind đọc [data] để cấp cho model, mỗi lần đọc có bản ghi
**Commit:** `b8eb4e0`

Plone duyệt (B): những gì model tính dựa trên — trạng thái, giả thuyết, các bước để học — mind lấy từ `[data]` qua một góc nhìn chỉ đọc ở T5, bên cạnh `ask`, `write`, `test`. Không trễ một chu kỳ như truy vấn, không chạy lại qua các tầng; mỗi lần đọc được ghi vào `[event]`, và datum ghi ra từ đó nêu những gì nó dựa trên. Phạm vi: đầu vào của model; trạng thái làm việc của mind vẫn của nó, và đã được ghi vào `[data]`. Là cơ chế mới của protocol: làm ở dil-arc3 trước như một DEVIATION, rồi tới đây, và protocol sẽ ghi điều này.

---

## [Unreleased] — 2026-10-04

### 21:40 — docs: hàng chờ cho việc đồng bộ xuống đĩa mỗi chu kỳ một lần
**Commit:** `dd6cfdc`

Plone duyệt: đồng bộ `[event]` và `[data]` xuống đĩa mỗi chu kỳ một lần thay vì sau từng bản ghi, như một hằng số DECIDE@IMPL; mặc định vẫn là từng bản ghi. Ở dil-arc3, việc ép đĩa chiếm khoảng 60% thời gian chạy (ls20: 1.316 s so với 539 s, lệnh trùng hệt). Lý do Plone chấp nhận: mất điện hay sập máy chỉ mất đoạn dữ liệu của chu kỳ đang chạy, còn khôi phục là việc của các bản commit. Làm ở dil-arc3 trước, ghi trong CLAUDE.md, mục Queued.

---

### 19:10 — docs: protocol v0.3.6 — nội dung datum đã sửa nằm trong [data]; snapshot để phục hồi
**Commit:** `68d948d`

Plone chỉ ra một lỗi diễn đạt nghiêm trọng: điều khoản về revision nói nội dung một datum từng có được "đọc từ snapshot". Commit dùng để chống mất dữ liệu và rollback khi hệ thống bị nhiễm virus, bị sybil attack hay injected prompt; nó nằm ngoài store, không thuộc đường đọc để học. Nay §9 và đặc tả nói: nội dung hiện tại của datum nằm trong `[data]`, nơi agent đọc nó; `[event]` ghi rằng việc sửa đã xảy ra; snapshot giữ nội dung của store **có chủ đích**, có mã băm, lưu ngoài store, không bao giờ bị ghi đè, để phục hồi khi bị tấn công trực tiếp. Hai chú thích trong `resist-event.ts` còn nói ngược lại; đã đưa vào hàng chờ trong CLAUDE.md.

---

### 18:30 — docs: hàng chờ cho chú thích code theo protocol v0.3.6
**Commit:** `45a782f`

Theo chỉ đạo của Plone, chú thích trong code (`cycle.ts`, `resist-event.ts`, `recollection.ts`) được đưa về protocol v0.3.6 sau, chỉ sửa chú thích, theo bản port của dil-arc3 đã làm trước. Plone phân xử: trí nhớ ở đây là quá khứ thật của sự việc, một tệp dấu vết quan sát được kiểu khoa học máy tính, không khẳng định gì về tính liên tục bản thể; đọc lại trí nhớ là tương tác với một Other ở Mode-A. Ghi trong CLAUDE.md, mục Queued.

---

### 18:05 — docs: protocol v0.3.6 — rút lại khẳng định "no layer learns from it"
**Commit:** `0b9c766`

Plone: câu "no layer learns from it" có thể bị bắt bẻ, vì mind có thể đọc dữ liệu trong store và trích cho learning, và đó là một kiểu học. Khẳng định này được bỏ khỏi §6.4, §9, đặc tả và AGENTS.md. Activity record vẫn là *trace, not experience* và không bao giờ thành scar. Dòng Changes-in-v0.3.6 giờ đếm đúng hai cách đọc được sửa. Chú thích trong code còn nhắc khẳng định này (`recollection.ts`, `cycle.ts`, `resist-event.ts`) và chưa được sửa; `recollection.ts` còn lập luận rằng log "is an Other and not a memory", trái với luật mới, và chờ Plone phân xử.

---

### 17:10 — docs: protocol v0.3.6 và đặc tả v8 — toàn bộ store là trí nhớ của agent
**Commit:** `6f96857`

Theo chỉ đạo của Plone: "Toàn bộ store/ của dil là trí nhớ của agent. Trong đó, [event] không thể bị sửa hay ghi đè mà chỉ được ghi mới và được đọc, còn [data] thì có thể." Luật được ghi vào protocol (§3, §9) và đặc tả.

- **Sửa những chỗ diễn giải khiến người đọc hiểu nhầm:**
  - activity record được giữ ngoài *experience*, không phải ngoài trí nhớ (§9);
  - `[data]` có thể sửa, không phải "bị ghi đè mỗi cycle" (§9, đặc tả, AGENTS.md);
  - một item `[event]` không mang tri thức làm việc, nhưng vẫn là trí nhớ (đặc tả).
- **Không đổi yêu cầu nào với implementation**, code không đụng tới: claim của store giữ `0.3.5`. README, AGENTS.md, CONTEXT.md trỏ tới file mới.

---

## [Unreleased] — 2026-09-27

### 23:55 — chore: smoke test mind với một language model thật
**Commit:** `ec72977`

Plone chỉ ra llama.cpp (b11149, bản CPU) và `Qwen3.6-35B-A3B-UD-IQ4_XS.gguf` trong thư mục Downloads của workspace. Server chạy cục bộ (`-c 8192 -t 12 --jinja`, không thinking), sẵn sàng sau 45 giây, và đã dừng sau khi thử.

[scripts/smoke-language-model.mjs](scripts/smoke-language-model.mjs): vòng chạy 12 cycle trên một thực thể có giá trị lặp chu kỳ ba (sun, sun, rain), mind nghĩ bằng `languageModel`.

- **Chạy trọn vòng.** 5 lần nghĩ (25–33 giây mỗi lần), 5/5 câu trả lời là JSON và được nhận, 0 request hỏng.
  - Điều model nói nay kỳ vọng thành kỳ vọng của vòng.
  - Mỗi câu trả lời thành một datum `thought`.
  - Model đọc field và dẫn nó trong lý do ("Given high trust and low alertness…").
- **Kết quả: 7/12 kỳ vọng đúng.** Luật `persistence` trên cùng chuỗi đúng 5/12. Model dừng ở giá trị đa số (sun) và trượt mọi lần rain.
- **Giới hạn của thiết kế, không phải của model:** mỗi thực thể chỉ có một giá trị kỳ vọng, và giá trị đó chỉ được sửa khi hỏng. Vì vậy model không thể nói "sun, sun, rồi rain". Cách dil-arc3 làm (model viết một chương trình `predict`) nói được điều đó. README ghi giới hạn này.
- Conformance của run: `1:pass 2:unverifiable 3:pass 4:partial 5:partial 6:pass 7:partial` (không có gate, nên §13.2 là unverifiable).

### 23:30 — feat: chỗ cắm model của mind nhận một language model (local qua địa chỉ, hoặc hosted qua key)
**Commit:** `4358977`

Bước cuối theo chỉ đạo của Plone: model ghép sau bằng API key, hoặc qua một đường dẫn chờ kết nối với model local.

- **[endpoint.ts](src/mind/endpoint.ts)**: `ModelEndpoint { url, model, apiKeyEnv, timeoutMs, extra }` và `chat()` theo `/chat/completions` chuẩn OpenAI-compatible (llama.cpp, vLLM, phần lớn nhà cung cấp).
  - **Vòng chạy mỗi cycle đồng bộ, còn `fetch` thì không.** Nên request được gửi từ một tiến trình Node ngắn hạn mà mind chờ. Chỉ dùng thư viện chuẩn, không thêm dependency.
  - **Key** được đọc từ biến môi trường mà `apiKeyEnv` chỉ tên, lúc gửi, và chỉ vào header `Authorization`. Có test kiểm key không có trong `[data]` lẫn `[event]`.
- **[language.ts](src/mind/language.ts)**: `languageModel`.
  - Chỉ được hỏi khi một kỳ vọng hỏng.
  - Được cho thấy: thực thể, những gì nó trả về trước đó, điều đã kỳ vọng, điều trả về, điều trí nhớ trả lời, và field. Có giới hạn, không bao giờ là toàn bộ lịch sử (INV-5).
  - Trả lời một object JSON: nay kỳ vọng gì, vì sao, hỏi trí nhớ gì, ra lệnh gì.
  - Mọi câu trả lời được giữ nguyên thành datum `thought`, kể cả câu không parse được.
  - Request hỏng thì không đổi gì, và lần sau model được cho biết.
  - Prompt không gọi tên môi trường nào.
- **Còn mở, đã ghi trong README:** kỳ vọng của model chưa gắn với datum nó viết (`heldBy`); chưa chạy với một language model thật (máy không có server model đang chạy). **405 test xanh.**

### 23:05 — feat: mind — phần tư duy, ngồi ở rule của T5; model là động cơ thay được của nó
**Commit:** `8722def`

Plone chỉ đạo dựng một góc mind trong dil-core theo mẫu của dil-arc3, có chỗ riêng cho model ghép sau (LLM qua API key, hoặc model local qua đường dẫn), để mind nhận được dữ liệu từ vòng. Trước đây dil-core không có host lẫn model để hoàn tất vòng di chuyển của dữ liệu: seam `predict` của T5 chỉ có `persistence`.

- **[src/mind/](src/mind/)**: `createMind(model)` là một `PredictRule`. Qua đó mind nhận mọi arrival và có bốn đường ra của vòng: kỳ vọng nó trả về, `ask`, `write`, `test`.
- **Việc của mind**, dù model nào:
  - kỳ vọng từ tình huống, không được thấy câu trả lời (INV-8);
  - nhìn điều trả về, và model học nếu nó học từ mỗi lần trả về;
  - nghĩ khi kỳ vọng hỏng, số lần mỗi cycle do `alertness` của field quyết định (`MIND_THOUGHTS_PER_CYCLE`);
  - hỏi trí nhớ, và câu trả lời đến lần nghĩ sau (được hỏi mới có, không đổ vào);
  - ghi điều học được kèm `builtFrom` (v0.3.4);
  - ra lệnh bằng test của T5 (§6.4) mà không tự chấm lệnh (INV-8).
- **`Model`** là chỗ cắm model: `expect`, `observe`, `think`, `propose`. `standingModel` làm mind đúng bằng luật tham chiếu; có test kiểm log expectation giống hệt `persistence`.
- Endpoint cho LLM (local hoặc API key) là bước sau. **397 test xanh** (8 test mới).

### 22:40 — docs: model thuộc mind, không thuộc host
**Commit:** `aa98da9`

Plone chỉnh lại: DIL là cơ chế vận hành xuyên suốt; host là vùng chứa, hành động, thu dữ liệu và đẩy về mind; mind là phần tư duy (tính toán, học, làm giàu dữ liệu, kỳ vọng, kiến tạo hành vi, ra lệnh lại cho host); model nằm trong mind. AGENTS.md và CONTEXT.md trước đây gọi model là cơ quan của host ("the host's model", "my model is reached this way"), trái với đặc tả gốc: host *"carries no self and contributes no self"* (DIL-en-v7 §2), và phần tư duy là *processor* của agent (§8.3).

- [CONTEXT.md](CONTEXT.md) có mục **§5a**: ba phần, mind ngồi ở đâu (rule của T5, field đến nó như đến mọi tầng), model là động cơ thay được của mind (§4: *parameter block*, không phải self), mind ra lệnh nhưng không tự chấm lệnh (INV-8), mind không phải self.
- [AGENTS.md](AGENTS.md) có mục tương ứng và thêm một điều cấm: không đặt model vào host.
- Mọi câu gán model cho host được sửa. Không đổi code.

### 22:26 — feat: GLOB-MOD mang ba trục; mọi tầng đọc một trục và bỏ phiếu từ điều chỉ nó thấy
**Commit:** `1e0a22a`

Plone chỉ đạo, sau khi kiểm dil-arc3 cho thấy field hầu như không được đọc: sáu khóa (`channelActivity`, `surprise`, `silence`, `interactions`, `resistanceConcentration`, `resistance`) được góp vào rồi không ai đọc, và giá trị field chỉ được đọc ở T7, appraisal và fit floor. Bản sửa T8 (`a1914f3`) đưa đầu ra của T8 vào field nhưng không vào hành vi. Plone: thiết kế theo mô tả trong đặc tả, không để trống.

- **Field chỉ mang khuynh hướng, không mang điều đã đọc** (DIL-en-v7 §2: *"how to read, never what is read"*). Ba trục đúng như đặc tả nêu làm ví dụ: `trust`, `alertness`, `exploration`, mỗi trục trong [0, 1], trung tính 0.5 ([field.ts](src/loop/field.ts)).
- **Mọi tầng đọc một trục** để dời ngưỡng hay hệ số đã khai của chính nó, và **bỏ phiếu** từ điều chỉ nó thấy (`FIELD_WIRING` trong [decisions.ts](src/loop/decisions.ts)). T8 bỏ phiếu `trust`, trục mà T4 và T6 đọc, đúng hướng *"routed by content"* của §7.
- **Luật đọc: hệ số trong [½, 1½].** Một bản đầu dùng 2v và các test bắt được: trục về 0 thì appraisal không còn cân kháng cự, span của T7 thành 0, bằng chứng của T6 ngừng tích lũy, fit floor vượt mọi confidence. Theo đặc tả, field quyết định thay cho tầng là vòng đã dừng. Nay field chỉ nghiêng, không xóa.
- **Field không chạm vào confidence.** §13.4 đọc confidence không tăng theo recurrence là dấu hiệu nạp lại. Vì vậy T5 đọc `exploration` (độ dài baseline) chứ không đọc `alertness` vào `SUFFICIENT_RECURRENCE`. Rule của T5 nhận nguyên field.
- Ở trung tính mọi tầng chạy đúng như tham chiếu. Quick-start vẫn 4 pass / 3 partial / 0 fail, run dài 6 / 1 / 0. **389 test xanh** (11 test mới trong [field.test.ts](src/loop/field.test.ts)).

### 15:19 — feat: bản chụp lưu thành cây đối tượng theo địa chỉ nội dung, như git lưu tree của commit
**Commit:** `1096476`

Plone hỏi vì sao bản chụp nặng, khi commit kiểu git vốn nhẹ. Marker vốn đã nhẹ (~420 byte); nặng là **payload**: mỗi lần commit ghi lại **nguyên khối JSON** của toàn hệ thống (lựa chọn 2-(a)). Ở dil-arc3, một lượt 400 cycle giữ 67 bản chụp, bản cuối 10 MB. Plone chỉ đạo sửa theo cơ chế của git.

- **Lựa chọn 2-(b).** Mọi object hay array trong bản chụp có JSON dài từ `MIN_OBJECT_BYTES` (1024, khai báo) trở lên được cất **một lần** trong `objects/`, tên là sha256 của nội dung, và đứng trong nút cha dưới dạng `{"#dil-ref": <hash>}`. Gốc nằm trong `state/`; hash của gốc là địa chỉ của bản chụp.
- Nhánh không đổi giữa hai lần chụp (một datum, một lưới, trạng thái một layer) là **cùng một đối tượng**: bản chụp chỉ tốn phần đã đổi.
- **Vẫn là cây Merkle:** mỗi đối tượng được kiểm hash khi đọc, nên sửa một byte là bị bắt; hash của gốc vẫn phủ toàn bộ trạng thái.
- Giá trị trông giống tham chiếu được bọc lại (`#dil-esc`), đọc ra đúng như cũ.
- **Bản chụp nguyên khối cũ vẫn đọc được.** `putState`/`getState` và recovery không đổi.
- **Không sửa protocol:** §9 đòi chụp *toàn bộ* hệ thống vào marker bất biến theo địa chỉ nội dung; cách cất là `DECIDE@IMPL`. **378 test xanh** (5 test mới).

### 08:07 — docs: luật chống rò rỉ thông tin trong CLAUDE.md
**Commit:** `9bbd2a5`

Plone yêu cầu thêm luật chống rò rỉ vào CLAUDE.md của mọi repo, sau khi phát hiện trailer `Claude-Session:` trong lịch sử của một repo khác. CLAUDE.md có thêm mục *Outbound disclosure (absolute)*:

- Không đưa lên link phiên Claude: không trailer `Claude-Session:`, không URL `claude.ai/code/session…`.
- Không đưa lên dữ liệu cá nhân của tác giả, kể cả trong metadata của tệp.
- Chỉ một trailer `Co-Authored-By` và footer PR đã được duyệt.
- Đọc lại mọi thứ trước mỗi lần push.

Lịch sử của dil-core đã được quét: không commit nào mang link phiên.

### 03:40 — feat: T5 phát ra test, tức hành động mà rule đẩy ra region
**Commit:** `a8ef7ce`

Plone duyệt: lệnh của mind chính là emission mà §6.4 dành cho T5, *"an action that pushes to the region to see whether the return matches the Expectation just built"*. Trước đây dil-arc3 đưa đề xuất của mind lên field, nên bị **trễ một nhịp**: theo INV-7, những gì góp vào field ở cycle N chỉ có hiệu lực từ N+1.

- **Rule ở T5 nhận thêm `test(action)`.** Hàm này ghi hành động thành một emission từ T5 (register ↔, một activity record) và không làm gì khác.
- T2 đọc được test đó ở cycle sau như mọi lateral emission. `CycleResult.tests` trao các test của cycle cho host.
- dil-core không có cơ thể nên chỉ ghi lại; host có cơ thể thì thực hiện.
- Tham số là tùy chọn, nên rule nào không test thì không đổi.
- **Không sửa protocol**, vì §6.4 đã có sẵn. **373 test xanh.**

---

### 02:10 — feat: protocol v0.3.5, mọi datum gặp mismatch đều mang scar
**Commit:** `4f5da8f`

Plone chốt: `scar` là tag, không phải chỗ giữ chỗ. Datum nào gặp mismatch thì sinh ResistEvent và gắn scar, nên store luôn có nhiều datum mang scar. Một mismatch có hai phía, cái được kỳ vọng và cái trả về. Trước đây chỉ phía trả về được gắn scar.

- **`Expectation.held_by`**: kỳ vọng ghi những datum mà nó *là*. Với luật persistence, đó là lần quan sát nó lặp lại. Với rule khác, đó là datum rule tự khai, ví dụ chương trình mà mind viết và dùng để suy nghĩ.
- **Khi kỳ vọng không khớp với dữ liệu region trả về**, mỗi datum trong `held_by` chuyển sang `scar`, mỗi datum một scar record mang cùng ResistEvent. Các bằng chứng khác trong cửa sổ không gặp mismatch, nên không bị gắn scar.
- **Datum mang scar được dùng lại thì trở về `running`.** Vì thế một chương trình cứ sai lại sẽ đi vòng giữa hai trạng thái, và người ngoài đọc được từng vòng.
- Rule khai tên không phải datum, hoặc unit không đến từ datum nào, thì bị từ chối. Dòng expectation trong `[event]` ghi `heldBy`.
- **Mismatch với dữ liệu từ store quay về** (bản sửa của chính agent) **không gắn scar cho phía kỳ vọng**: hành động của chính agent không phải là region kháng cự.
- **Checker C6** fail khi kỳ vọng nêu datum chưa có dấu vết vào store, hoặc datum không mang scar dù kỳ vọng đã va chạm với region.
- Protocol lên v0.3.5 bằng `git mv`, substrate claim `0.3.5`. Các test trước đây ghim "một scar mỗi mismatch" nay ghim hai. Đột biến tắt phần gắn scar phía kỳ vọng thì test mới fail. **370 test xanh.**

---

### 01:05 — fix: reflection là nhận định của người đọc, trỏ vào vết, không phải kể lại va chạm
**Commit:** `3a186b4`

Plone chỉ ra khi xem dil-arc3: một người đọc (peer) chỉ đưa lại cho agent **chính va chạm agent đã ghi** là "đơn thuần là kể lại". Ý của protocol là một khác biệt về góc nhìn: A không nghĩ mình đang vấp, B nghĩ A đang vấp và nói ra. Đó là nhận xét không có tính đúng-sai, và mismatch là giữa A và B.

- **Trước:** `formReading` bắt reading phải trỏ vào một scar đã ghi, còn `collisionCoordinates` chỉ liệt kê scar. Người đọc chỉ có thể trả lại va chạm mà agent tự viết ra. Đó là nguồn chiều theo, agent tự diễn giải lại được (§8.3, §8.4), và mù với loại lệch mà agent không thấy (§8.2).
- **Sau:** reading trỏ vào **một cycle mà vết của agent đã ghi**, có scar hay không đều được, và mang **nhận định riêng của người đọc**. Cycle mà vết chưa từng ghi thì bị từ chối. `traceCycles` thay `collisionCoordinates`.
- Tag E được khai báo lại; README cập nhật. Câu "a collision read into coordinates" trong protocol §8.4 giữ nguyên. **365 test xanh** (4 test về tọa độ scar được thay bằng 3 test mới).

---

## [Unreleased] — 2026-09-24

### 20:10 — feat: protocol v0.3.4, datum được viết ghi lại nó được dựng từ đâu
**Commit:** `c2c0cd2`

Plone duyệt hướng (2) và văn bản quy phạm. Mỗi datum mà agent viết, dù viết mới hay sửa, phải ghi **id của các datum mà nó được dựng từ**, không ghi nội dung. Đây là cùng một khái niệm protocol đã có ở `Expectation.built_from` và `Directive.built_from`.

- **`WriteRequest.builtFrom` là bắt buộc.** Nó liệt kê unit trong cửa sổ T5, unit đang thấy, hoặc id của datum được gợi lại. Nếu không dựng từ gì thì ghi `[]`.
- **Driver giữ một `WeakMap` nối unit với datum xuyên cycle.** Nó từ chối ngay id không tồn tại, unit không đến từ datum nào, hoặc lần viết không khai `builtFrom`.
- **Id được ghi vào mục `written` của cycle-seal.**
- **Checker (C6)** fail nếu datum được viết thiếu `builtFrom`, hoặc trỏ tới datum chưa có dấu vết lúc vào ở cycle đó.

Protocol lên v0.3.4, bằng `git mv`; đặc tả v7 giữ nguyên. Substrate claim `0.3.4`. Đột biến tắt phép kiểm thì test log giả mạo fail. **366 test xanh.**

---

### 19:15 — fix: mỗi record và mỗi datum lấy giờ đúng lúc nó xảy ra
**Commit:** `9073ddf`

Phát hiện khi chạy thật dil-arc3 với LLM nghĩ bên trong T5. Driver chỉ đọc đồng hồ **một lần mỗi cycle**, rồi đóng giờ đó lên mọi record và mọi datum trong cycle. Hệ quả:
- 17 phút LLM nghĩ ở T5 **không hiện ở đâu** trong `[event]`, vì mọi dòng của cycle đều mang giờ lúc cycle bắt đầu;
- chương trình được viết ở cuối cycle cũng mang giờ bắt đầu cycle.

Trong khi §9 yêu cầu log ghi mỗi chuyển đổi *"as it occurs"*, và timestamp của datum là lúc nó *"is first stamped"*.

Giờ các record sau lấy giờ **đúng lúc được ghi vào log**: layer-exit, provenance, emission, revision, expectation, resistance-reading, ResistEvent và directive. Phản hồi môi trường và datum được viết lấy giờ lúc vào `[data]`. Cycle datum giữ giờ bắt đầu cycle, và cycle-seal có thêm `closedAt`.

Test dùng đồng hồ giả, mỗi lần đọc tăng 1. Nó kiểm:
- thời gian nghĩ hiện ra giữa T4 và T5;
- datum được viết mang giờ sau lúc nghĩ;
- cycle-seal bao trọn các record của cycle;
- giờ không đi lùi theo thứ tự log.

Đã thử 2 đột biến đưa về giờ chung của cycle, và cả hai đều bị test bắt. **362 test xanh.**

---

### 18:50 — fix: scar được gợi lại chuyển trên đúng datum mà record nêu tên, và chỉ một lần
**Commit:** `dc7a9a7`

Lỗi này có từ `276f30a`, lúc scar được chuyển sang nằm trên datum phản hồi. Khi kênh `recollection` gợi lại một scar, driver vẫn ghi `scar → running` cho `cycle-N`. Nó ghi lại **mỗi lần gợi lại**, kể cả khi datum đã `running` rồi, và không hề cập nhật `[data]`.

Cách sửa:
- `RecalledFrom` giờ mang datum mà record nêu tên, và chỉ dùng `cycle-N` khi record không nêu datum nào.
- Driver chỉ chuyển datum khi nó thật sự đang là `scar`, và cập nhật `[data]` cùng lúc với dòng log.

Test của recollection giờ gieo cả `[data]` như một store thật vẫn giữ. Thêm 1 test: scar nằm trên datum phản hồi, chuyển trên đúng datum đó, và chỉ một lần. **358 test xanh.**

---

### 18:30 — fix: cycle datum chỉ thành scar khi thứ nó mang theo va chạm
**Commit:** `6c74f0c`

Xử lý việc trong hàng chờ, theo bốn quy tắc Plone đã duyệt:
1. Một outcome nó đã dự phóng va chạm: `projected → scar`.
2. Có dự phóng nhưng outcome đã dự phóng không va chạm: `projected → running`, kể cả khi một phản hồi khác va chạm.
3. Absence, tức va chạm không có datum phản hồi riêng: cycle datum đứng thay, `→ scar`.
4. Không có dự phóng mà một phản hồi va chạm: cycle datum giữ `running`.

Quy tắc 3 được áp dụng cho mọi va chạm không có datum phản hồi riêng, gồm absence, phản hồi host không nhận vào, và thứ đến từ store. Lý do là scar record phải chứa một datum mang tag `scar`.

**Để ngỏ:** va chạm của thứ đến từ store (datum được gợi lại hoặc do agent viết) vẫn do cycle datum đứng thay, không nối với datum riêng. Nếu nối thì lần một datum được sửa quay về, lệch với kỳ vọng "không đổi" của persistence, sẽ bị gắn scar, dù đó là thay đổi SELF_WRITTEN.

Số ResistEvent và scar record không đổi; chỉ provenance của cycle datum đổi. README không còn việc nào trong hàng chờ. Có 5 test mới trong `cycle-scar.test.ts`. Khi đột biến về quy tắc cũ, đúng 2 test ứng với quy tắc 2 và 4 fail. **357 test xanh.**

---

### 17:40 — feat: migrate code lên protocol v0.3.3: `nascent`, cửa vào theo nguồn, `write`, `revision`
**Commit:** `44309b7`

**Rule dự đoán có thêm hàm `write`:**
- **Viết mới** (không kèm `datumId`): datum đi qua tagging-gate, vào ở `nascent` và mang cycle-mark của cycle viết ra nó.
- **Sửa** (kèm `datumId`): nội dung đổi, provenance giữ nguyên, và `[event]` có một dòng `revision` không mang nội dung.

Trong cả hai trường hợp:
- bộ tag của datum được ghi vào activity record, mục `written`;
- sang cycle sau, datum đến qua T1, T2 đọc lần viết là của chính agent (SELF_WRITTEN), và datum chạy hết các tầng;
- với datum `nascent`, lúc đó nó chuyển `nascent → running` và giữ nguyên cycle-mark.

**Phản hồi của môi trường và cycle datum** vào thẳng `running` qua `admitArrival`, nên không còn dòng `prior → running` cho chúng.

**Cue có thể mang `provenance`,** nên rule hỏi được "những gì đã va chạm", ví dụ `{kind: frame, provenance: scar}`.

**Checker:**
- chấp nhận cạnh `nascent → running`;
- mỗi cửa vào chỉ được đi qua một lần;
- datum rời `nascent` phải có tag trong record của cycle đã viết nó;
- datum được viết phải chạy đủ T1 tới T8 ở cycle sau;
- **datum nào chạy hoặc bị sửa mà không có dấu vết lúc vào thì fail.**

**Phiên bản:** tag schema 2 → 3, protocol claim 0.3.2 → 0.3.3. Substrate đòi `protocol` khớp chính xác, nên store claim dưới 0.3.2 bị từ chối. Riêng việc tăng schema thì substrate vẫn chấp nhận: lúc lập kế hoạch em đã nói nhầm chỗ này.

7 test cũ được sửa theo ý định ban đầu của chúng. Một ví dụ: test "vào `prior` hai lần" trước đây dựa vào dòng `prior → running` sẵn có của cycle datum, nên giờ phải tự chèn đủ hai dòng. Thêm 8 test trong `write.test.ts`. Đã thử 2 đột biến (bỏ hành động write khỏi thứ T2 đọc; tắt phép kiểm dấu vết lúc vào), và cả hai đều bị test bắt. **352 test xanh.**

---

### 16:55 — docs: protocol v0.3.3 và đặc tả v7: `nascent`, cửa vào theo nguồn, sửa datum
**Commit:** `f8230de`

Plone duyệt từng điểm. Hai file được đổi tên bằng `git mv` để giữ lịch sử.

- **Thêm vị trí provenance `nascent`** cho datum mà agent viết mới hoàn toàn. Nó mang cycle-mark của cycle viết ra nó. Sang cycle sau, nó đến qua T1, được T2 gắn SELF_WRITTEN, chạy hết các tầng, rồi đi `nascent → running`. `prior` và `nascent` là hai cửa vào một chiều; bốn vị trí còn lại vẫn xoay vòng như cũ. Định nghĩa ghi rõ `nascent` nói về nguồn gốc của datum, không phải một phần của self (§7). Tên này được chọn để tránh nhầm với nhãn SELF_WRITTEN/ENV_PUSHED ở T2.
- **`prior` được giữ đúng định nghĩa của nó:** dữ liệu host có sẵn trước khi vòng lặp chạy. Phản hồi của môi trường và cycle datum đi qua tagging-gate rồi vào thẳng `running`, và được phân biệt bằng `domain`. Mọi lần vào đều phải ghi bộ tag vào `[event]`.
- **Sửa một datum đang giữ không phải là đưa datum mới vào:** nội dung đổi, provenance giữ nguyên. T2 gắn SELF_WRITTEN cho thay đổi đó, và `[event]` có một dòng ghi lại việc sửa, không mang nội dung. Nội dung cũ đọc từ snapshot của commit; độ mịn tùy nhịp commit, là `DECIDE@IMPL`.
- **Hợp đồng T1** nói rõ phản hồi của môi trường vào store ở `running`.
- **§6.4:** store trả lời một query bằng những gì nó đã có trước cycle đặt câu hỏi.
- **§13 C6** áp dụng cho mọi lần vào và mọi lần sửa.
- Mục `Changes-in-v0.3.3` yêu cầu: *"an implementation that versions its stored tag schema MUST bump that version"*.

AGENTS.md, CONTEXT.md và README.md giờ trỏ tới file mới. Code vẫn theo v0.3.2 cho tới khi migrate xong; README đã ghi rõ điều này.

---

### 16:20 — docs: ghi hàng chờ, cycle datum có còn thành scar không
**Commit:** `c413f34`

Mục "Deferred" trong README trước đây ghi trống. Giờ nó có một việc: từ `276f30a`, phản hồi của môi trường là datum chuyển sang `scar`, nhưng cycle datum *cũng* vẫn thành `scar` mỗi khi có va chạm. Với absence thì chỉ có cycle datum để gắn. Còn khi đã có phản hồi thật sự va chạm, việc cycle datum cũng thành scar có thể là thừa. Sửa chỗ này sẽ đụng tới forward-building, nên để sau (theo thống nhất với Plone).

---

### 15:55 — fix: dữ liệu môi trường trả về là datum, và scar nằm trên nó
**Commit:** `276f30a`

Trước giờ driver **không coi thứ môi trường trả về là dữ liệu**. Mỗi chu kỳ chỉ có một datum là cycle datum do driver tự tạo, với payload là số tín hiệu. Hễ có va chạm là chính cycle datum đó bị gắn `scar`. Tức là tag `scar` nằm trên một bộ đếm, còn mismatch thì không biết mình lệch so với cái gì. §3 định nghĩa: *"A `scar` has collided with resistance and held"*. Nếu thứ được đem ra so với kỳ vọng không phải là datum, thì tag không có chỗ để gắn.

Giờ mỗi thứ môi trường trả về:
- đi qua tagging-gate vào `[data]` dưới id `signal-<cycle>-<i>`;
- chạy như `running` và để lại dòng log ở mọi tầng nó rời;
- ghi bộ tag (không ghi nội dung) vào activity record, mục `admitted`;
- khi kỳ vọng về nó lệch thì **chính nó** chuyển `running → scar`, và scar record chứa nó kèm `datumId`.

Host khai báo tag qua `AdmitPolicy`. Mặc định `admitReturn` giữ mọi thứ, gắn `domain: region`, `source`, `format`. Cycle datum vẫn đại diện cho cả chu kỳ, và cho absence, vì ở đó môi trường không trả về gì.

Store query giờ **chỉ trả lời bằng những gì store đã có trước chu kỳ đặt câu hỏi**, nên thứ vừa đến không bị gợi lại như trí nhớ của chính nó. Checker kiểm đường đi của các datum này (C3) và việc chúng vào qua cổng (C6). Checker cũng đọc flow mode từ cycle-seal, vì flow mode là thuộc tính của chu kỳ.

Đã thử đột biến: bỏ dòng loại trừ ra thì test về trí nhớ fail. **344 test xanh.**

---

### 15:14 — feat: rule dự đoán tự hỏi store thứ nó còn thiếu
**Commit:** `1e2d826`

Trước giờ **chỉ T3 hỏi được store, và chỉ hỏi về thứ vừa đến**. Trong khi đó, phần của vòng lặp biết mình đang thiếu gì là rule dự đoán ở T5, nơi tư duy nằm, lại không có đường nào để tìm tới trí nhớ. Nó chỉ nhận những gì được đưa tới.

§6.4 đã có sẵn đường cho việc này: *"emission is a lateral capability any layer MAY invoke: when a layer's own work requires pushing to the region — to obtain what it lacks"*. Giờ T5 trao cho rule một hàm `ask(cue)`. Hàm này **chỉ phát được store query, không phát được gì khác**: rule chọn thứ nó cần đọc, nhưng vẫn không hành động, và một kỳ vọng không bao giờ trở thành một lựa chọn. Query này là một emission như mọi emission khác:
- register ↔;
- một activity record ghi T5 là tầng phát;
- câu trả lời đến T1 ở chu kỳ sau và chạy qua mọi tầng.

Vì vậy những gì rule đã đọc đều nằm trong dấu vết. Không có hằng số nào đếm hay giới hạn số lần rule hỏi.

Test kiểm năm điều:
1. Query của rule được ghi với T5 là tầng phát.
2. Câu trả lời tới được rule ở chu kỳ sau.
3. Datum được hỏi chuyển sang `running`.
4. Datum không được hỏi vẫn ở `prior`.
5. Bộ kiểm không đánh fail claim nào.

**336 test xanh.**

---

## [Unreleased] — 2026-09-23

### 17:33 — fix: datum được gọi lại để lại đường đi và bộ tag của chính nó trong log
**Commit:** `d358902`

Đọc log của một lượt chạy thật: **960 dòng layer-exit, và cả 960 đều thuộc datum chu kỳ.** Một datum được gọi lại từ store đã đi T1..T8 mà không để lại dòng nào. Floor-tag của nó đứng yên ở tầng nhận vào, và tag của nó chỉ nằm trong `[data]`, thứ sửa được. §9 đòi *"every layer a datum exits MUST be recorded"* và không có tầng đi xuyên. §13.6 đòi bên thứ ba xác nhận từ dấu vết rằng *"host data entered only via the tagging-gate"*.

Giờ mỗi lần datum được gọi lại rời một tầng, log ghi một dòng dưới id của chính nó, và floor-tag của nó được đóng theo tầng vừa rời. Activity record của chu kỳ mang **bộ tag đầy đủ** của nó (fixed và open): **chỉ tag, không bao giờ có nội dung**. Activity record là dấu vết, không phải trải nghiệm, và §9 giữ dấu vết đầy đủ *"without letting uncontested information into the agent's memory"*. Chu kỳ không gọi lại gì thì ghi y hệt trước.

Bộ kiểm đọc được cả hai điều. Đường đi của datum được gọi lại phải phủ T1..T8 trong chu kỳ nó chạy (C3). Mọi datum rời `prior` phải có một bộ tag hợp lệ với gate trong activity record của chu kỳ đó (C6, §13.6). Datum nào rời `prior` mà trong log không có tag thì bị đánh fail. **333 test xanh.**

---

### 16:22 — fix: T2 đọc mọi emission, nên kết quả của một query khép vòng về đúng nó
**Commit:** `9b0bbdf`

§6.4 luật 3: mọi hành động đã phát *"MUST be readable by T2 at the next cycle as 'the action just emitted', closing the path: emit → region returns → T1 ingests → T2 matches"*. T2 trước giờ **chỉ thấy nước đi cuối chu kỳ**, nên một query của T3 không bao giờ được đọc lại, và thứ nó mang về chỉ có thể bị xếp là do môi trường đẩy vào.

Giờ T2 nhận thêm các hành động mà các tầng đã phát phụ ở chu kỳ trước. Mỗi kết quả trả về từ store đến như một thay đổi quan sát được, **có giá trị là chính query đã gọi nó**. T2 khớp hai thứ đó và xếp kết quả là `SELF_WRITTEN`: chính query của tác tử đã tạo ra nó. Nội dung thì **vẫn không phải của tác tử**. Agency và provenance là hai câu hỏi khác nhau.

Transducer giờ cũng có thể mô tả một tín hiệu là **nói về nhiều thứ** (một danh sách mô tả). T3 hỏi về từng mô tả mà nó chưa hỏi. **328 test xanh.**

---

### 16:08 — feat: T3 hỏi store của chính tác tử, và một `prior` được gọi lại thì chạy
**Commit:** `5bb031a`

**Dữ liệu `prior` được nhận vào rồi không ai hỏi tới.** Dữ liệu host qua tagging-gate được đóng tag `prior` rồi nằm yên trong `[data]`, nên không bao giờ chạy và không bao giờ đi cạnh `prior → running` mà §9 định nghĩa. Đây là **lần thứ sáu** cùng một khuôn: một kênh có mặt trong topology mà không ai rút điện.

Cơ chế đã có sẵn trong đặc tả. §6.4: *"T3 emits a query: it opens or calls a channel to ingest actively"*, và §6 liệt kê *query returns* trong đầu vào của T1. Giờ T3 làm đúng việc đó. Transducer của một kênh có thể mô tả thứ vừa đến theo các chiều open tag mà host khai (§9 lớp open, tag F). T3 hỏi store bằng chính mô tả ấy, **mỗi mô tả chỉ hỏi một lần**. Store trả về mọi datum có open tag mang đủ các cặp của cue. Câu trả lời vào ở T1 chu kỳ sau và đi qua đủ các tầng như mọi thứ khác. Datum được gọi lại đi `prior → running` đúng lúc đó, nhận cycle-mark của chu kỳ ấy, và bước đi được ghi vào `[event]`. **Index chính là lớp open tag**, dùng đúng như §9 đã đòi; không thêm gì vào tag schema.

Trí nhớ được **gọi lại theo gợi ý, không tràn vào**: thứ không cue nào khớp thì nằm yên, cue đã hỏi thì không hỏi lại. T7 cũng thôi ghi vắng mặt cho datum được gọi lại ở những chu kỳ không ai hỏi nó. Đo trước khi sửa: host không báo presence thì datum ấy bị ghi vắng mặt mọi chu kỳ từ chu kỳ thứ hai. Host không mô tả gì thì hành vi giữ nguyên. **326 test xanh.**

---

### 05:02 — fix: T8 đóng vòng trở lại thay vì đổ vào bồn chứa
**Commit:** `a1914f3`

**Không ai đọc đầu ra của T8.** `relValues` và `socialEdges` được sinh ra mỗi chu kỳ rồi bị bỏ, nên đỉnh của meaning-channel là một **nhánh chết** — trái INV-1 (*"every layer output MUST have a path back to some layer's input"*) và trái §6.2, vốn nói thẳng *"T8 closes back into the loop, **not into a sink**"*.

Meaning-channel không mang đầu ra của T8 xuống được — INV-3 cấm. **Trường thì mang được**, và có hiệu lực từ N+1. Nên T8 giờ góp hai sự việc **chỉ nó thấy**: có bao nhiêu tương tác Other↔Other nó ghi nhận (`interactions`), và kháng lực **dồn tới đâu** giữa các Other nó xếp hạng (`resistanceConcentration`) — bằng 1 khi một Other làm toàn bộ việc kháng cự, bằng 1/N khi trải đều, bằng 0 khi chưa có gì kháng cự.

Đây là **lần thứ năm** cùng một khuôn trong bản cài đặt này: một kênh có mặt trong topology mà không ai rút điện. **316 test xanh.**

---


### 04:32 — ci: đổi nhánh mặc định sang `main`, và CI chạy theo nó
**Commit:** `d7e1755`

Nhánh mặc định đổi tên từ `master` thành `main`, cho khớp quy ước của mọi repo khác do tài khoản này tự tạo. Việc đổi tên làm trên GitHub, nên tên cũ được tự chuyển hướng và nhánh mặc định được cập nhật luôn.

Chỗ phụ thuộc duy nhất vào tên nhánh là trigger của CI (`on: push: branches: [master]`), và đó là một cái bẫy **im lặng**: trigger trỏ tới một nhánh không còn tồn tại thì không báo lỗi, nó chỉ **không bao giờ chạy nữa**, trong khi pull request vẫn chạy bình thường. Nên trigger được sửa cùng lúc, và **chính lần đẩy bản sửa đó là phép kiểm chứng**: CI đã chạy trên `main` (run `35831990929`, `push`, **success**) thay vì được giả định là sẽ chạy.

Các dòng nhắc `master` trong những mục CHANGELOG cũ là lịch sử, được giữ nguyên.

---


### 04:10 — docs: ghi đúng tên model đang làm việc trong Commit Format
**Commit:** `ed065dc`

Trailer đồng tác giả trong [AGENTS.md](AGENTS.md) ghi `Claude Opus 5 (1M context)`. Model làm việc đã chuyển sang **Opus 5.5**, mà trailer là một **khẳng định về ai đã viết mã** — ghi sai model, dù chênh lệch nhỏ, vẫn là ghi sai tác giả. Giờ dòng đó ghi `Claude Opus 5.5`.

Mục CHANGELOG cũ ghi lại lần sửa trước (Opus 4.8 → Opus 5) là **lịch sử**, được giữ nguyên như đã viết.

---


### 03:38 — feat: luật dự đoán báo được lên trường
**Commit:** `ece454d`

Chỗ nào host đặt model, thì **model là thứ duy nhất đọc tình huống đủ gần để nói được điều gì về nó** — mà **một luật không phải một tầng**, nên nó hình thành được kỳ vọng và **không báo được gì**. Lý giải của nó về tình huống của chính nó bị **tính rồi vứt đi**.

`PredictRule` giờ nhận `contribute`, kênh đi lên trường, **gắn vào T5** vì chính luật do T5 khai đã tạo ra đóng góp đó. Luật không có gì để báo thì **bỏ tham số**, nên `persistence` không đổi.

`attentionWidth` giờ tổ hợp **sự việc thứ ba**:

```
(1 + strangeness + contextNovelty) / max(1, otherCount)
```

`strangeness` là **cái mới của THỰC THỂ**, `contextNovelty` là **cái mới của TÌNH HUỐNG** — một host có thể có đầy cái thứ hai và **không có** cái thứ nhất, và host đã đo đúng là như vậy: nó **luôn biết** mình vừa dùng affordance nào, nên `strangeness` bằng 0 **mãi mãi**, còn cái mới của tình huống thì biến thiên.

Động cơ là **một phép đo, không phải sự đối xứng**: truy vết trên game sống, trường giữ **hai hằng số và ba đại lượng phẳng từ chu kỳ 8**. Nó gần như không có ngữ cảnh để tổ hợp, và **thứ duy nhất biết ngữ cảnh thì nằm ở phía bên kia khe này**. **313 test xanh.**

---

### 03:12 — feat: chú ý là TỔ HỢP của những gì trường đang giữ, không phải công thức của một tầng
**Commit:** `5ade036`

T6 tính `1/N` rồi đóng góp **câu trả lời** — điều đó biến chú ý thành **hằng số của một tầng đơn lẻ**. Nó không phải vậy: chú ý là **thứ cả trường đang giữ**, tổ hợp từ những **sự việc** mà từng tầng báo lại từ chỗ đứng của riêng nó.

Nên mỗi tầng giờ góp **đúng sự việc chỉ nó thấy được**, **trọng số 1 đều nhau**, và **không quyết định gì** về hệ quả:

| Tầng | Khóa | Sự việc |
|---|---|---|
| T3 | `channelActivity` | vùng vừa nói bao nhiêu trong chu kỳ này |
| T4 | `strangeness` | tỉ lệ thứ đến mà **không buộc được** vào thực thể nào |
| T5 | `surprise` | vùng lệch khỏi kỳ vọng bao xa, **ngay lúc này** |
| T6 | `otherCount` | đang **GIỮ** bao nhiêu Other (tích lũy) |
| T7 | `silence` | bao nhiêu thứ được chờ mà không tới |

Rồi T7 **đọc độ rộng ra từ tổ hợp** chứ không đọc một con số ai đó đưa sẵn:

```
attentionWidth = (1 + strangeness) / max(1, otherCount)
```

Chú ý **hẹp lại khi vòng lặp giữ nhiều hơn**, và **rộng ra khi thứ đến thôi quy được về đâu** — tình huống lạ xứng một cái nhìn dài hơn, tình huống đông mà quen thì không. **Cả hai đầu vào đều là sự việc từ ngữ cảnh và môi trường, không phải núm điều chỉnh** — đó là toàn bộ điểm của thay đổi này.

Tổ hợp vẫn là khai báo được và chỉnh được, và **trường rỗng tổ hợp ra 1**, nên host không báo gì thì hành vi tham chiếu không đổi. `ATTENTION_GAIN` vẫn nhân thêm cho host nào muốn nói thẳng.

T7 đọc hai khóa kia bằng **hằng chuỗi cục bộ** chứ không import từ T4 và T6, nên nó **không tạo phụ thuộc meaning-channel** lên chúng (INV-3): trường là kênh xuống và không mang ràng buộc kiểu đó. **313 test xanh.**

---

### 02:41 — fix: độ rộng chú ý do T6 đặt, không phải T8
**Commit:** `8c22b10`

T8 nhận việc này trước, và **nó không chạy**. T8 xếp hạng các Other **có mặt trong chu kỳ này**, mà `input.others` chỉ mang đúng những cái đó — nên ở host mà mỗi chu kỳ chỉ một thực thể trở về, T8 thấy **N = 1 mọi lần** và độ rộng không bao giờ nhúc nhích. Đo trên lượt chạy `ls20` thật: **gain đứng yên ở 1.0 suốt cả 80 chu kỳ** trong khi bốn affordance đang được giữ. Thiết kế sai, và **phép đo là thứ bắt được nó** — không phải suy luận.

"Vòng lặp đang giữ bao nhiêu Other" là kiến thức **tích lũy**, và T6 là tầng tích lũy nó: nó chính là Other-Model Synthesis, toàn bộ trạng thái của nó là một map các Other đã gặp. Nên đóng góp chuyển về đó và đọc `state.size`.

Có test ghim: bốn thực thể, mỗi chu kỳ **chỉ một cái** trở về, và gain ra `1/4` chứ không phải `1`. Docstring của T8 giờ ghi lại **vì sao nó không phải tầng đúng**, để việc này không trôi ngược về.

Đo lại sau khi sửa, trên `ls20` (T6 tích lũy 5 thực thể → gain 0.2):

| span khai báo | hiệu dụng | absence | kháng lực thật |
|---|---|---|---|
| ∞ | ∞ | 225 | 2 |
| 8 | 1.6 | 76 | 2 |
| **4** | **0.8** | **3** | **2** |
| 2 | 0.4 | 1 | 2 |

**225 → 3** ở span khai báo bằng 4, C3 vẫn sống, và cột kháng lực thật **vẫn không đổi ở mọi mức**. **311 test xanh.**

---

### 02:19 — feat: kênh đi LÊN của GLOB-MOD, và T8 đặt độ rộng chú ý
**Commit:** `bff8987`

INV-7 viết: *"**Every layer contributes** to it as one competing parameter; contributions blend, re-weighted each cycle, **never last-write-wins**."* Thực tế: **không tầng nào đóng góp được.** `process` nhận `field` và `emit`, hết; người gọi `glob.contribute` **duy nhất** trong toàn bộ bản cài đặt là **driver**, một lần mỗi chu kỳ, với một khóa cứng ở trọng số cứng.

Với đúng một người đóng góp thì **mọi mệnh đề của câu đó đều rỗng**: *"every layer contributes"* — sai; *"one competing parameter"* — không có gì cạnh tranh; *"blend, never last-write-wins"* — vô nghĩa, vì **một** đóng góp đem trộn **chính là** lần ghi cuối. Cỗ máy blend đã tồn tại, đã có test, và **không ai với tới được**.

`ContributeFn` là **chiều thứ ba** một tầng có thể chuyển động, đối xứng với hai chiều kia: `field` **xuống** như nền chỉ-đọc, `emit` **ra** vùng, `contribute` **lên** trường. Như emission, nó được `runLayer` **gắn vào chỉ số của chính tầng đó**, đệm lại, rồi trao cho driver — tầng không bao giờ tự khai chỉ số và không bao giờ chạm thẳng vào GLOB-MOD.

Nó **không phá INV-3**, vốn chỉ chi phối meaning-channel. §5 nói rõ: *"when an upper layer alters GLOB-MOD it changes the field, which then conditions every layer from above"*, và việc điều kiện hóa vẫn chỉ xảy ra ở **N+1**. Có test khẳng định đúng thời điểm đó.

**Rẻ hơn ước lượng:** TypeScript cho phép hàm ít tham số thỏa chữ ký nhiều tham số, nên **bảy tầng không cần `emit` lẫn `contribute` thì không phải đụng tới**. Chỉ các chỗ gọi thẳng `process()` trong test mới cần thêm đối số. (Ước lượng ban đầu — *"đụng cả 8 tầng"* — là sai và đã sửa.)

**T8 là người dùng đầu tiên.** Nó là tầng duy nhất nhìn thấy **có bao nhiêu Other cùng lúc**, nên cũng là tầng duy nhất nói được chú ý đang bị **dàn mỏng tới đâu**: nó đóng góp `attentionGain` **nghịch với N**, vì *chú ý tới bốn thứ không phải là chú ý tới một thứ bốn lần*. T7 đọc con số đó thành "thực thể ở lại trong kỳ vọng bao lâu", nên **span không còn phải dò tay theo từng host**. Gain trơ nếu host không khai span hữu hạn — Infinity nhân gì cũng là Infinity — nên host im lặng vẫn giữ hành vi tham chiếu.

Và một test **cuối cùng cũng chạy được** mệnh đề blend với **hai** người đóng góp cùng đặt một khóa: kết quả là **trung bình có trọng số**, không phải cái chạy sau. **310 test xanh.**

---

### 01:52 — feat: chú ý trên tình huống — trường nâng sàn fit
**Commit:** `bebc412`

Nửa sau của chú ý, và là **nửa an toàn**. Forward-building trước nay lấy **bất cứ thứ gì kho ủng hộ** (`confidence > 0`) làm vật liệu. Giờ trường nâng được sàn đó lên, nên vòng lặp chỉ dựng từ cái nó **được ủng hộ mạnh** — chính là việc chọn lọc mà `H_COUNT` vốn đã làm, nay có thêm **sàn dưới** bên cạnh **trần trên**.

Hai cách đọc hiển nhiên hơn của *"gác kỳ vọng bằng ngưỡng confidence"* **đều không an toàn**, và em xác định bằng cách kiểm mã chứ không bằng trực giác:

- **Cho trường co giãn `Expectation.confidence`** sẽ **phá §13.4**. Con số đó được ghi vào `[event]`, và bộ kiểm tra conformance **đánh trượt** lượt chạy nào có *"confidence did not rise though recurrence climbed"*, gọi đó là **chữ ký kẻ nạp lại** của INV-5. Một gain chú ý đang co lại sẽ khiến một vòng lặp tích lũy **lành mạnh** bị báo là giả mạo. Có test khẳng định chuỗi `(recurrence, confidence)` ghi ra **giống hệt nhau** dưới sàn cao và sàn thấp, và rằng nó **thật sự là một đường dốc lên**.
- **Bỏ qua thực thể có confidence thấp ở T5** nghĩa là không có kỳ vọng → không có `PredErr` → **kháng lực của hồi đáp đó không được đăng ký**, đúng định nghĩa Mode-A thuần của §8.2, cài đặt có chủ ý. Có test khẳng định: dưới một sàn cao đủ để chặn sạch forward-building, một hồi đáp trái ngược **vẫn sinh ra vết sẹo** gắn đúng thực thể đã kháng cự.

Nên sàn chỉ chạm vào **cái được DỰNG TIẾP từ đó**. Mọi thực thể vẫn có kỳ vọng, mọi hồi đáp vẫn gặp kỳ vọng của nó, mọi lệch vẫn được đăng ký, và `confidence` vẫn là **hàm thuần của tích lũy**.

`FIT_FLOOR` mặc định 0, nên hành vi tham chiếu không đổi. **300 test xanh.**

---

### 01:26 — feat: chú ý ở T7 — vòng lặp thôi đòi lại mọi thứ
**Commit:** `3134990`

Kỳ vọng trước nay **phẳng**. Mọi thực thể từng thấy đều bị kỳ vọng trở về mỗi chu kỳ, **vĩnh viễn**, vì không chỗ nào trong vòng lặp có khái niệm *đang chú ý tới cái gì*. Với một thực thể thì điều đó vô hình; với N thực thể mà mỗi chu kỳ chỉ một cái trở về thì đó là **N−1 vắng mặt giả mỗi chu kỳ**. Đo trên host thật: **444 trong 481 vết sẹo** là loại vắng mặt đó. Vòng lặp không phân biệt nổi *"đã im lặng"* với *"đang không được chú ý"*.

Hành vi cũ giờ được **ghi thành test** thay vì giả định, gồm cả vòng tròn bốn thực thể sinh ra ba vắng mặt mỗi chu kỳ.

Hai cổng, **cả hai cộng thêm và có mặc định**, nên host không khai gì thì hành vi tham chiếu không đổi:

- **`T7Input.present` — lời của vùng.** Thực thể mà vùng nói là không có ở đó thì không im lặng, chỉ là không có mặt. *Im lặng giả định phải có cơ hội lên tiếng.* Được luồn từ `HostCycleInput` qua `gatherT7` như **host ingest**, giống T1 và T3, nên INV-3 không dính vào. (Port ngược từ `dil-arc3`, vì lỗi nằm ở thượng nguồn.)
- **`attentionSpan`, nhân với `attentionGain` của trường — lời của trường.** Thực thể mà vòng lặp không còn hướng tới thì không bị chờ đợi.

**Đây là tầng ĐẦU TIÊN trong dil-core thật sự đọc trường điều biến.** Trước đó mọi `process()` đều *nhận* `field` và **không tầng nào dùng** — T4 và T5 còn không khai tham số — nên lý do của INV-7 chỉ đúng tại bước appraisal. Một test cho thấy hai T7 có **lịch sử tích lũy giống hệt nhau** lại kỳ vọng khác nhau dưới hai trường khác nhau, đúng nghĩa câu *"Same data plus a different field yields different meaning."*

**Lằn ranh chú ý không được vượt** là của §8.2: vòng lặp *"lets the external returns go unregistered"* chính là Mode-A thuần, và một cổng chú ý chặn hồi đáp sẽ **là** thất bại đó, được cài đặt có chủ ý. Nên cổng này chỉ chạm vào **cái bị ĐÒI LẠI**. Có test giữ: thực thể ra khỏi chú ý năm chu kỳ, khi trở về **vẫn được đăng ký**, và được kỳ vọng lại ngay chu kỳ sau.

**Khai rõ, rút từ phép đo:** `span = 0` sẽ xóa sạch cơn lũ, và **cố ý không chọn**. §8.1 **C3** đòi phát ra missing-InfoUnit khi một sự kiện được kỳ vọng không xảy ra, mà vòng lặp không kỳ vọng gì thì **trượt C3 do cấu tạo**. `span = 1` cắt vòng tròn từ ba vắng mặt xuống một. **Chú ý thu hẹp kỳ vọng; nó không được thủ tiêu kỳ vọng.**

Cũng là lựa chọn có chủ ý: snapshot cũ (chưa có `lastSeen`) phục hồi thành **vẫn đang chú ý**, không phải ngoài chú ý — phục hồi không được lặng lẽ thu hẹp cái vòng lặp kỳ vọng.

`tsc --noEmit` sạch, **294 test xanh** (282 → 294).

---

## [Unreleased] — 2026-09-23 (tiếp)

### 00:41 — feat: kênh truy hồi kháng lực — cuối cùng thì kho cũng trả lời
**Commit:** `8455418`

§9 đặt kho làm chỗ ngồi của kinh nghiệm — *"The self accrues from scars"* — và §10 buộc kho riêng phải mang kênh truy hồi kháng lực, *"otherwise drift is certain"*. **Cả hai điều khoản trước nay không được thỏa ở đâu cả.** Không thành phần nào trong vòng lặp đọc kho: [cycle.ts](src/loop/cycle.ts) gọi `data.put` một lần mỗi chu kỳ và không bao giờ đọc lại, nên sẹo được ghi ra rồi không bao giờ trở về, và ba cạnh §9 định nghĩa cho sự trở về đó — `scar → running`, `scar → simulated`, `scar → projected` — **không thể phát**. Đo trên một lượt chạy thật: cả ba đều 0 lần.

Luật cập nhật của [T5](src/loop/layers/t5.ts) trở thành khe khai báo được, với `persistence` làm mặc định nên hành vi tham chiếu không đổi khi host không khai gì. [recollection.ts](src/loop/recollection.ts) là kênh đó: nó nhận `ReadableEventLog` và **không gì khác**, nên *"Mode-B returns; it does not write"* (§8.4) đúng **do kiểu dữ liệu**, không phải do kỷ luật.

Chú ý §10 gọi tên cái gì: truy hồi **kháng lực**, không phải truy hồi dữ liệu. Nên đầu ra duy nhất của log là **một kỳ vọng**: đọc `[event]` → kỳ vọng → vùng trả lời → mismatch → sẹo. Không gì khác đi qua.

**Kỳ vọng vào khe nào là chỗ chịu lực.** Bản ghi cấp **kỳ vọng**, không bao giờ cấp quan sát. `recurrence` đếm quan sát, và §13.4 đọc *confidence leo cùng recurrence* làm dấu hiệu phân biệt tác tử tích lũy thật với *"a reloading impostor [that] cannot make either climb"*. Cho hồi tưởng vào khe quan sát thì tác tử tự thổi phồng độ tin cậy bằng cách đọc lại log của chính mình — **thành đúng kẻ mạo danh mà dấu hiệu đó sinh ra để bắt**. Một test ghim điều này: một lần chạm thế giới được tích, không phải hai.

Hồi tưởng khóa theo **tình huống** qua hàm khóa do host cấp, nên bản ghi trả lời về *nơi tác tử đang đứng* chứ không phải về thực thể nói chung. Chỉ **sẹo** mới rút ra được, giữ đúng ranh giới §9 vạch giữa kinh nghiệm và dấu vết. Sẹo absence bị bỏ qua: nó ghi rằng *không có gì trở về*, nên trong đó không có gì để nhớ lại.

Driver ghi `scar → running` cho mỗi vết sẹo được rút ra, **theo khóa datum của chính vết sẹo đó** chứ không phải của chu kỳ hiện tại — có test khẳng định, vì ghi nhầm sang datum chu kỳ sẽ biến cạnh ấy thành trang trí.

**Khai rõ những gì chưa làm:** `scar → simulated` và `scar → projected` vẫn chưa phát, vì chỉ `scar → running` có cơ chế thật đứng sau; và bản thân `[data]` vẫn chưa được đọc. **Giới hạn khai rõ:** bản ghi được viết bởi chính lăng kính giờ đang đọc nó, nên cái này bắt được trôi dạt *theo thời gian*, không bắt được thiên lệch *đứng yên*. Nó yếu hơn một người đọc ngoại lai và không thay thế reflection của §8.4.

`tsc --noEmit` sạch, **282 test xanh** (265 cũ + 17 mới).

---

## [Unreleased] — 2026-09-22

### 16:44 — chore: để package import được như một thư viện
**Commit:** `3f5bf47`

[package.json](package.json) chỉ khai `bin` và không gì khác, nên `import ... from "dil-core"` **phân giải về rỗng** — Node không có điểm vào nào để nhìn. Gói này trên thực tế là một công cụ dòng lệnh tình cờ chứa một thư viện. Thêm `main`, `types` và bản đồ `exports` trỏ vào điểm vào đã biên dịch mà `tsc` vốn sinh ra từ [src/index.ts](src/index.ts); thêm `files` để bản publish mang theo `dist`; thêm script `prepare` để lần cài thẳng từ git tự build, vì `.gitignore` loại `dist/` nên bản clone không có sẵn. **Kiểm từ bên ngoài chứ không suy đoán:** một dự án ESM riêng đặt cạnh, `import` gói này, phân giải đủ **140 export** và gọi được vào chúng. `tsc --noEmit` sạch, 265 test xanh.

---

### 16:12 — docs: ghi đúng tên model đang dùng trong Commit Format
**Commit:** `917df25`

Trailer đồng tác giả trong [AGENTS.md](AGENTS.md) ghi `Claude Opus 4.8`, không còn khớp với model thực sự làm việc. Ghi công sai tên tác giả, dù nhỏ, vẫn là ghi công sai — nên dòng đó giờ ghi đúng thứ đang được ký.

---

### 16:12 — chore: khai MIT-0 trong metadata dataset card của HuggingFace
**Commit:** `9ef8c7a`

Lần đổi giấy phép **bỏ sót** front matter của dataset card, vẫn còn `license: mit`: lần quét đầu phân biệt hoa thường nên không thấy, lần quét lại không phân biệt thì ra ngay. Danh sách định danh của Hub **không có** MIT-0 ([tài liệu Hub](https://huggingface.co/docs/hub/repositories-licenses)), nên áp đúng lối đi tài liệu chỉ: `license: other` kèm `license_name: mit-0` và `license_link` trỏ vào [LICENSE](LICENSE) mà repo đã có.

---

### 16:06 — chore: thêm .mailmap gộp hai danh tính tác giả
**Commit:** `6a39bfa`

77 commit đầu (30/06–07/07) đứng tên tài khoản phụ của chủ repo, 80 commit sau đứng tên tài khoản chính, nên `git shortlog` và biểu đồ đóng góp của GitHub báo **hai** người cho công việc của **một** người — lệch với [CITATION.cff](CITATION.cff) vốn chỉ ghi một tác giả. `.mailmap` ánh xạ danh tính phụ về danh tính chính: `git shortlog -sne` giờ ra đúng một dòng, 157 commit. Đây là thay đổi **hiển thị**, không đụng object commit nào. Phương án viết lại lịch sử đã được cân nhắc và **loại**: force-push chỉ bỏ tham chiếu chứ không xoá commit khỏi máy chủ GitHub, nên địa chỉ cũ vẫn truy cập được theo SHA trong khi toàn bộ 157 SHA đổi mới — trả giá thật để lấy một lịch sử chỉ *trông* sạch. Lý do đó viết thẳng trong file.

---

### 16:06 — chore: đổi giấy phép sang MIT-0
**Commit:** `b59663e`

ARC Prize 2026 buộc mọi mã **do người nộp viết** phải mở dưới giấy phép công cộng rộng rãi, nêu đích danh CC0 và MIT-0. MIT còn điều khoản giữ ghi công, nên một bài nộp `import` gói này sẽ không thoả điều kiện — mà phần đáng chấm chính là gói này chứ không phải lớp adapter bọc ngoài. Thay [LICENSE](LICENSE) bằng văn bản SPDX của MIT No Attribution, rồi theo định danh đó qua [package.json](package.json), [CITATION.cff](CITATION.cff) và cả hai chỗ [README.md](README.md) nhắc tới. Chủ sở hữu bản quyền không đổi và là tác giả duy nhất của mọi commit (xem mục `.mailmap` ở trên), nên không cần sự đồng ý của bên thứ ba. MIT-0 chỉ **bỏ bớt** một điều kiện, nên ai đã nhận bản cũ theo MIT vẫn giữ nguyên mọi quyền đang có. `tsc --noEmit` sạch, 265 test xanh.

**Còn lệch:** bản mirror trên HuggingFace (`plonemraz/dil-core`) vẫn ghi MIT — chưa đồng bộ.

---

## [Unreleased] — 2026-08-04

### — chore: thêm trường repository vào package.json
**Commit:** `7c321ce`

Rà 17 link tương đối trong README trước khi cân nhắc đổi sang URL tuyệt đối. Kết luận: **không đổi** — HuggingFace resolve link tương đối đúng và còn phân biệt `blob` (file) với `tree` (thư mục), ví dụ `src/loop` → `/datasets/plonemraz/dil-core/tree/main/src/loop`. Đổi sang tuyệt đối sẽ đá người đọc HF sang GitHub và đóng cứng tên nhánh `master` vào text (hỏng âm thầm với mọi fork/branch). Nơi link tương đối **thật sự** hỏng là npmjs.com, vì npm viết lại chúng dựa trên trường `repository` — trường này đang thiếu. Thêm `repository` (git+https tới GitHub) là đủ, không đụng README. JSON hợp lệ, `tsc --noEmit` sạch.

---

### — docs: thêm mục Citation vào README
**Commit:** `33c39ce`

[CITATION.cff](CITATION.cff) chỉ GitHub đọc được (dựng nút "Cite this repository"); HuggingFace **không** parse CFF nên dataset card `plonemraz/dil-core` không lộ chút thông tin trích dẫn nào. Thêm mục `## Citation` ngay trước `## License` với khối BibTeX `@software` khớp đúng CITATION.cff (tác giả, `version 0.1.0`, MIT, ORCID trong trường `note`). Kèm một đoạn phân biệt: trích dẫn **implementation** thì dùng khối trên, trích dẫn **protocol** thì nêu `DIL-protocol-v0.3.2.md` (v0.3.2) — nhất quán với nguyên tắc protocol là normative đã nêu ở đầu README. Chỉ docs.

---

### — chore: thêm .gitattributes mặc định của HuggingFace (quy tắc LFS)
**Commit:** `be343ef`

Repo dataset `plonemraz/dil-core` khi tạo qua web đã tự sinh commit khởi tạo `b81bf59` gồm `README.md` 21 byte và `.gitattributes` 60 dòng (55 quy tắc `filter=lfs`: `*.parquet`, `*.bin`, `*.h5`, `*.safetensors`…). Lịch sử đó không liên quan tới lịch sử local nên sẽ bị đè bằng force push; copy `.gitattributes` vào repo trước để không mất quy tắc LFS phòng khi sau này thêm file nhị phân lớn. Repo hiện không có file nào khớp các quy tắc này.

---

### — docs: thêm CITATION.cff
**Commit:** `3119d2c`

Metadata trích dẫn chuẩn **CFF 1.2.0** do chủ repo soạn: tác giả Mai Phuc Huynh (alias Plone Mraz) kèm ORCID, `version: 0.1.0`, `license: MIT`, `date-released: 2026-08-04`, `repository-code` trỏ GitHub. GitHub đọc file này để dựng nút "Cite this repository". Đã đối chiếu các trường kiểm được: version khớp [package.json](package.json), license khớp [LICENSE](LICENSE), và cụm "append-only, hash-chained" trong `abstract` khớp cơ chế thật ([src/store/decisions.ts](src/store/decisions.ts) `EVENT_TAMPER_EVIDENCE` — chuỗi sha256 + `dil verify`), không phải mạo nhận.

---

### — docs: thêm front matter dataset card cho HuggingFace vào README
**Commit:** `45dc495`

Chuẩn bị mirror repo lên HF dưới dạng **dataset repo public** `PloneMraz/dil-core`. HF đọc khối YAML front matter ở đầu `README.md` để dựng dataset card, nên thêm `license: mit`, `language: en`, `pretty_name`, `tags`. Chọn thêm thẳng vào README chung (thay vì tách nhánh `hf` riêng) để GitHub và HF luôn đồng bộ, đổi lại GitHub render khối đó thành một bảng nhỏ ở đầu trang. Không đụng mã/nội dung README.

---

## [Unreleased] — 2026-07-24

### — docs: đồng bộ câu chốt + thay "rule"→"command" ở CONTEXT/AGENTS (hướng A)
**Commit:** `865cce5`

Tiếp nối sửa README: câu chốt "one sentence to keep" trước lặp y hệt ở cả ba file mà mới chỉ README được sửa → đồng bộ [CONTEXT:159](CONTEXT.md#L159) và [AGENTS:239](AGENTS.md#L239) về cùng *"DIL is the law of that operation, never its actor"*. Trong metaphor sovereign **giữ lại** (CONTEXT §1, AGENTS §Sovereign), thay chữ **"rule" (bị phủ định) → "command"** — vì "rule" đụng với sự thật DIL *chính là* một tập rule (invariants, tag schema); "command" đúng nghĩa idiom, vốn đã được body giải thích ("does not command each action"). Thêm một mệnh đề nói rõ: DIL **áp luật nhưng không tự hành động; luật ≠ hành động**. Các "rule(s)" hợp lệ (coding rules, defined tag-change rules) giữ nguyên. Chỉ docs.

---

### — docs: bỏ cách ngôn "reigns; it does not rule" trong README (nói thẳng)
**Commit:** (docs)

Cách ngôn "DIL **reigns; it does not rule**" đứng trơ trong README mời người đọc tranh cãi ngữ nghĩa: bản thân DIL *là* một tập rule (invariants…), nên đối lập reign/rule đọc như tự mâu thuẫn. Viết lại 2 chỗ ở README nói thẳng ý đồ, không chẻ chữ: DIL là **luật của CÁCH vận hành** (invariants, dòng chảy dữ liệu), **không phải kẻ hành động** — "DIL is the law of how the machine runs, not an actor within it … the agent, not DIL, is what acts" và câu chốt "DIL is the law of that operation, never its actor". Không đổi mã/hành vi. (Motif "reign not rule" ở CONTEXT §1 / AGENTS §Sovereign — nơi *có giải thích* — tạm giữ; xem báo cáo về việc đồng bộ câu chốt lặp ở CONTEXT/AGENTS.) **Commits:** `ad6ee88` (engines + CI), `2a34d99` (LICENSE)

Ba việc cũ chưa làm, đã xử lý:
- **LICENSE:** repo trước không có giấy phép (mặc định all-rights-reserved) và package.json không có trường `license`. Thêm **MIT LICENSE** (copyright Plone Mraz, 2026 — do chủ repo chọn), đặt `"license": "MIT"`, ghi mục License trong README.
- **CI:** không có `.github/`. Thêm [.github/workflows/ci.yml](.github/workflows/ci.yml): trên push `master` + PR → `pnpm install --frozen-lockfile` → typecheck (`tsc --noEmit`) → `pnpm test` (compile + `node --test`) trên Node 24. Đã kiểm frozen-lockfile install cục bộ (xanh).
- **engines:** package.json không khai runtime. Thêm `engines.node ">=24.0.0"` — mốc mà `node:sqlite` (kho `[data]`) chạy **không cờ** `--experimental-sqlite` (đúng cái test script dựa vào; máy dev là Node v24.14), kèm `packageManager` pin đúng pnpm repo dùng.

Không đụng mã nguồn/logic; không đổi hành vi (265 test giữ nguyên). **Commit:** `9753e4d`

Ba thứ phân tích cạn-nguồn / new-in-kind cần — không thứ nào cần bộ phân loại mismatch ("kind" ở §8.3 là *tính mới*, không phải taxonomy):

**(a) Ghép tường minh.** Dòng expectation nay mang `source` (== entity cho value-mismatch) — khóa ghép tường minh tới `scar.source_id` — nên bên thứ ba tương quan được tín hiệu học với các va chạm của một nguồn mà không phải đoán quy ước nội bộ.

**(b) Phủ absence.** T7 nay nêu **entity nào** im lặng + recurrence (`AbsenceReading`, vẫn là `PredErr`), và cycle ghi một dòng **`resistance-reading`** cho mỗi absence (source "region" — khóa ghép tới absence scar) — nên nguồn kháng cự bằng cách nín cũng đo được per-source, không chỉ value-mismatch.

**Absorption (§8.3).** Hàm thuần `measureAbsorption` đọc các reading đó, gom theo chủ thể kháng cự, báo per-source: nguồn **còn sai số ở recurrence cao = phanh thật** (còn collision new in kind); nguồn **sai số về 0 = đã học thuộc** (chỉ deceleration). Tín hiệu **bùng khi mọi nguồn đủ-thăm-dò đều đã hấp thụ**. Lộ qua `daemon.absorptionSignal()`; là **observability, KHÔNG phải tiêu chí §13** (§13.7 là *source* diversity — trục khác) — nêu trung thực, không mạo nhận conformance. serialize/deserialize + inspector + round-trip cập nhật. **7 test mới, 265 tổng, tsc sạch.** E2E: absence → `resistance-reading region/weather`; run học thuộc → `absorbed` + "deceleration only, not a real brake (§8.3)".

---

### — feat: genesis manifest — hiến pháp DECIDE@IMPL của run vào [event] (§9, §8.5)
**Commit:** `da5f7c6`

Cấu hình DECIDE@IMPL mà một run vận hành dưới đó **không có trong [event]**: bên thứ ba đọc chỉ log **không biết** thresholds, appraisal anchor + định danh transducer, Mode-B source, reflection mechanism, hay lựa chọn store/forward-building — nên **không re-appraise được** trace dưới đúng hằng số đã chi phối nó (§8.5). Per-line `schemaVersion` chỉ mô tả *tag schema*; hằng tunable không nằm đâu trong log (một phần config chỉ ở commit marker — ngoài [event], trong commit DAG, và chỉ khi có CommitStore). Thêm **bản ghi manifest một-lần** (kind LogRecord top-level mới `"manifest"`, không gắn datum) ghi làm **dòng [event] ĐẦU TIÊN** trên log rỗng, tại `daemon.start()`. [runtime/manifest.ts](src/runtime/manifest.ts) gom các hằng đã khai **verbatim** (không tự chép lại → không lệch khỏi decisions.ts). Nó **được hash-chain** như mọi dòng — chống-giả-mạo, không tách rời khỏi run — và ghi **một lần**: log resume (không rỗng) giữ manifest genesis, không có cái thứ hai. serialize/deserialize, inspector (`[manifest] …`), và kiểm §13.6 well-formedness đều xử lý; requisition vẫn không ghi gì (genesis thuộc daemon, lúc start). **5 test mới, 258 tổng, tsc sạch.** E2E: record #0 là manifest, `dil verify` chain nó, `decisions` mang trọn hiến pháp.

---

### — feat: ghi `PredErr.delta` vào dòng expectation — sai số dự đoán mỗi cứ thăm dò (§6.3 T5)
**Commit:** `5115524`

Dòng `[event]` expectation mang `confidence` + `recurrence` nhưng **thiếu `PredErr.delta`** — độ lớn sai số dự đoán T5 phát mỗi cứ thăm dò. Giá trị **đã nằm sẵn trong scope** ngay chỗ ghi (`r.predErr.delta`) mà bị bỏ, nên **đại lượng đo chính** của việc theo dõi sai số dự đoán **không đọc được từ log**: với cứ **không va chạm** (delta nhỏ/0) không có scar → mất hẳn; với cứ va chạm chỉ lưu `expected`/`received` (nội dung), không lưu **giá trị** delta. **Một trường vào bản ghi đã có:** `ExpectationActivity` + `recordExpectation` thêm `delta`; [cycle.ts](src/loop/cycle.ts) truyền `r.predErr.delta`; serialize/deserialize + inspector (`err=`) cập nhật. Giờ sai số **mỗi** cứ thăm dò đều ở trong trace — bên thứ ba đo được **độ chính xác dự đoán theo thời gian**, không chỉ ramp confidence. Bỏ `signed` vì trên dòng này luôn `+` (âm/absence là của T7, ngoài vòng expectation). **2 test mới, fixture cập nhật, README refresh. 253 test, tsc sạch.** E2E: err ramp `0,0,1,0,1` qua run sun,sun,rain,rain,sun.

---

### — feat: CLI `dil` thật trên store đĩa — `bin` không còn trỏ vào barrel rỗng
**Commit:** `bc3aaa4`

`bin` trong package.json trỏ `dil` vào `./dist/index.js` — một barrel re-export thuần 43 dòng, **không shebang, không xử lý argv** — nên `npm install -g` tạo lệnh `dil` **không làm gì** (exit 0, kèm một `ExperimentalWarning` SQLite lạc lõng vì barrel kéo `node:sqlite`). Nó quảng cáo một lệnh **không tồn tại**. Dựng **cửa trước thật** — đúng mục đích của bộ máy conformance/audit: bên thứ ba đọc một `[event]` store lạ trên đĩa mà **không phải viết code**. Thêm [cli.ts](src/cli.ts) (entry thực thi nhỏ, tsc giữ shebang) ủy quyền cho `run(argv, out, err)` trong [cli-run.ts](src/cli-run.ts) — hàm **thuần, unit-test được**, trả exit code (`0` ok / `1` lỗi usage-hoặc-đường-dẫn / `2` verify-gãy). Ba lệnh **chỉ-đọc**, mỗi lệnh là vỏ mỏng bọc hàm đã export/đã test: `dil verify` (`verifyJsonlSink`), `dil inspect` (`inspectEventLog`), `dil conformance` (`renderConformance(checkConformance(...))`). Không mở sink ghi, không đụng gì (adapter log chỉ-đọc trên `readLogRecords`); import module cụ thể chứ không qua barrel → **không nạp `node:sqlite`, hết cảnh báo**. `conformance` báo trung thực **§13.2 Host = unverifiable** (không có gate từ store đĩa). `bin` nay trỏ `./dist/cli.js`; README có mục CLI. **11 test CLI (252 tổng), tsc sạch.**

---

### — docs: cập nhật README về đúng hiện trạng (số test, dòng `[event]` mới, công thức hash)
**Commit:** `c06e653`

Rà lại README sau các cải tiến gần đây, thấy **4 chỗ cũ** (chỉ docs): số test **233 → 241**; phần mô tả nhật ký `[event]` và ví dụ `inspectEventLog` **bỏ sót** hai loại dòng mới thêm — **crystallization** (§7) và **expectation** (INV-5) — đã bổ sung cả hai, và sửa số record mẫu (**46 → 44**, kiểm từ run 3-cycle thật); công thức hash-chain ghi `seq + prev + record` nhưng đã gồm `schemaVersion` từ 8f20041 — sửa thành `seq + prev + schemaVersion + record`, kèm ghi chú log tiền-versioning bị từ chối theo phiên bản (policy B). Số liệu conformance (4/3/0 ngắn, 6/1/0 dài) kiểm lại vẫn đúng.

---

### — fix: INV-1 `assertClosedLoop` không còn là check rỗng ruột (§5)
**Commit:** `ab04a91`

Check dead-branch thứ hai **rỗng ruột**: `sources` và `hasOutgoing` cùng được nạp từ **một `edge.from`** trong cùng vòng lặp → luôn là **hai set bằng nhau**, nên `!hasOutgoing.has(layer)` **không bao giờ đúng**. Chỉ mỗi ca `SINK` tường minh là thực sự bị bắt; một **dead-branch thật** — layer nhận output nhưng không có cạnh ra — **lọt qua** (`assertClosedLoop([{from:1,to:2}])` pass dù T2 dead-end). Doc cũ cũng tự mâu thuẫn ("a source with no outgoing edge" là bất khả — source luôn có cạnh ra). **Sửa:** dựng `sources` (from) và `targets` (to) thành **hai set khác nhau**, halt khi có target nào **không** là source — output của nó dead-end, không có đường về loop, đúng vi phạm INV-1. Cập nhật test "passes" thành cycle đóng thật (trước chỉ pass vì check rỗng — node 3 thực ra dead-end), thêm test cho ca dead-end mà code cũ bỏ lọt. Canonical 8-cycle và bắt SINK không đổi. **1 test mới (241 tổng), tsc sạch.**

---

### — fix: log `[event]` tiền-versioning bị từ chối nhất quán theo phiên bản (policy B)
**Commit:** `ed09544`

Ca biên tầng hash-chain (bên thứ ba báo, đã tự tái lập): 8f20041 vừa **đổi công thức băm** (thêm ô `schemaVersion`) vừa đóng dấu schema thẳng ở **2** trong một bước — nên mọi dòng ghi **trước** đó (kỷ nguyên tiền-versioning) **không có** `schemaVersion` và được băm theo công thức cũ *không có ô version*. `verifyChain` khi đó gãy ngay dòng 0 với lý do mơ hồ **"content break"**, như thể bị giả mạo. Tệ hơn: substrate lại **nâng claim** một store v1 lên v2 (policy A cũ) trong khi chain của chính store đó **không verify được** — trạng thái **incoherent** (claim bảo hợp lệ, gốc-tin-cậy bảo gãy). Cách "coi thiếu = v1" **không chạy** (đã kiểm: `hashChainEntry(...,1,...)` ≠ hash cũ) vì đây là đổi *công thức*, không phải thêm trường.

Xử lý bằng **policy B** (khai tường minh, HONEST STATUS, `SCHEMA_VERSIONED_SINCE` trong decisions.ts): log tiền-versioning nằm **ngoài** chuỗi versioned. `verifyChain` giờ từ chối dòng khuyết `schemaVersion` **theo phiên bản**, nêu rõ ranh giới (8f20041), không còn "content break". Và `claimSubstrate` **từ chối** store stamp dưới ranh giới ngay tại cửa (clean non-start), nên hệ **không bao giờ** nâng claim lên một log không verify được — **substrate và chain nay vẽ cùng một lằn ranh** (đây là câu trả lời cho mâu thuẫn substrate↔chain). Policy A (nhánh verifier dual-format vĩnh viễn) ghi nhận là phương án **bị loại**: chi phí bảo mật ~0 nhưng fork gốc-tin-cậy mãi mãi cho những store mà ở 0.1.0 (chưa user ngoài) chỉ là sản phẩm dev vứt đi; ranh giới là **một-lần** vì công thức đã đóng băng từ schema 2. Nếu sau này có user/store thật thì xét lại A trước 1.0 — đã khai rõ. **2 test mới/đổi (240 tổng), tsc sạch.** Repro gốc nay trả `ok:false` với lý do phiên bản.

---

### — feat: INV-5 accumulation đo được từ trace, không còn tự khai (§13.4)
**Commit:** `1c9ffaa`

Guard INV-5 ([assertAccrual](src/invariants/guards.ts)) **tự khai** (`kind: "accrue" | "load"` do người gọi khai) và **còn không được wire vào loop thật**; claim §13.4 "cycle-marks non-decreasing" là **proxy rỗng** mà một impostor reload cũng qua; confidence ramp có thật nhưng chỉ nằm trong bộ nhớ T5 + một unit test nội bộ — **bên thứ ba không đo được**. Đưa **hệ quả quan sát được** vào trace: một dòng `[event]` lean `expectation` mỗi (entity, cycle) mang `confidence` + `recurrence` (type `Expectation` thêm `recurrence`). §13.4 giờ **ĐO** chữ ký tích lũy từ các dòng đó — gom theo entity, đòi confidence **ramp theo recurrence tới bão hòa**; **recurrence reset**, hoặc recurrence tăng mà confidence (chưa bão hòa) **không tăng**, → **FAIL** đúng chữ ký reloading. Một impostor không bộ nhớ thì không có gì để làm hai con số leo, nên **không giả được ramp** trên hệ lạ chỉ từ trace. Thêm form serialize/deserialize + render inspector. §13.4 vẫn `partial` (self-continuity third-party vẫn cap), nhưng **bằng chứng INV-5 nay là trace-measured, không phải tin lời khai**. Ranh giới trung thực: đây đo *chữ ký* tích lũy, không chống kẻ ghi số giả vào log — đó là lớp toàn vẹn log (append-only + hash-chain). **6 test mới (239 tổng), tsc sạch.** E2E: `weather conf 0.00→0.33→0.67→1.00` theo recurrence 0→3, claim accumulation pass.

---

### — docs: sửa các tuyên bố status cũ phát hiện khi audit toàn repo
**Commit:** `6fbfd4c`

Audit một lượt toàn repo, thấy **3 chỗ doc lệch thực tế** (không có lỗi code): [README.md](README.md) status ghi "215 tests" → nay **233**; [AGENTS.md](AGENTS.md) nói test files "not yet authored" → **đã có** (`src/**/*.test.ts`, chạy bằng `pnpm test`, nay liệt kê trong khối lệnh); [inspector.ts](src/store/inspector.ts) gọi việc nối vào live daemon là "stage-5 work" → stage 5 đã build, reframe thành *standalone read-only view* mà deployment trỏ vào stores của daemon. **Đã kiểm chứng kèm:** build + 233 test sạch; DECIDE@IMPL tag A–H đều đã khai; một run đa nguồn đa dạng chấm **6 pass / 1 partial / 0 fail** đúng như README; git tree sạch (chỉ `.claude/settings.json`); không còn `layer_trace`/provenance-3-state mô tả sai; không có TODO/FIXME/HACK tồn đọng.

---

### — docs: dọn sạch mô tả `layer_trace` cũ trong comment source (v0.3.2 §6.1)
**Commit:** `ee396e8`

Nhiều comment trong `loop/` và `store/` vẫn mô tả datum **hiện tại** như thể còn "accruing a floor-tag and a layer_trace entry at each layer" và nhắc type `LayerTrace` **không còn tồn tại** — mâu thuẫn với thiết kế thật: path được ghi thành các dòng `layer-exit` gọn trong `[event]`, **không** nằm trên running-type field (v0.3.2 §6.1 đã drop `layer_trace`). Đã sửa: header của [cycle.ts](src/loop/cycle.ts), [layer.ts](src/loop/layer.ts), [layer.test.ts](src/loop/layer.test.ts) (floor-tag stamping + dòng `layer-exit` trong `[event]`, không có layer_trace); comment bước `runLayer`; danh sách borrowed-shapes ở [types.ts](src/loop/types.ts) + [index.ts](src/loop/index.ts) (bỏ `LayerTrace` ma); [resist-event.ts](src/store/resist-event.ts) (tối thiểu bảy tag = 4 fixed + ≥3 open, path nằm ở log); doc floor-tag ở [tags.ts](src/store/tags.ts). **Tiện thể** sửa một dòng kề cũng cũ ở tags.ts mô tả provenance là 3-state ("prior | running | scar") — từ v0.3.2 là **đồ thị 5-state** — và gỡ một field `layer_trace` sót trong object fixture của test. Chỉ comment + một field test chết; không đổi hành vi. **233 test, tsc sạch.**

---

### — feat: tách trace-verifiable khỏi structurally-guaranteed trong conformance (§13)
**Commit:** `93f7fb1`

§13 định nghĩa conformance = *"confirmable from traces alone"*, nhưng nhiều tiêu chí tựa một phần vào những sự thật **không đọc được từ `[event]`**: channel separation, đóng vòng INV-1, **vắng** action-arbiter, Mode-B không giữ store handle (đều *structural*), cộng reflection (*declared*) và self-continuity (*third-party*). Checker vốn **đã biết** các hạng này nhưng chôn trong văn xuôi của một `verdict` phẳng duy nhất → chữ PASS nói quá những gì trace chứng minh. Đưa hạng bằng chứng thành **first-class**: mỗi tiêu chí phân rã thành `claims`, mỗi claim mang `EvidenceBasis` (`trace | structural | declared | third-party`); **verdict cuộn lên từ claims** (claim `third-party` **cap ở partial**, không bao giờ pass). Bảng render thêm dòng **Evidence** (đếm claim theo basis + *bao nhiêu tiêu chí xác nhận được HOÀN TOÀN từ `[event]`* — ở đây **2/7**: §13.6, §13.7) và gắn basis mỗi claim, nên người đọc không nhầm một PASS *structural* với PASS *trace-confirmed*; auditor tính lại được "trace-only conformance" bằng cách lọc `basis === "trace"`. Giữ `verdict`+`detail` cuộn-lên (back-compat). **6 test mới (233 tổng), tsc sạch.**

---

### — feat: expose emission như năng lực ngang cho các layer (§6.4)
**Commit:** `18717a4`

Emission provenance đã được biểu diễn (`issuing_layer`, register ↔, một activity record) nhưng **capability chưa thực sự expose**: `process()` không nhận handle emit nào, nên chỉ driver phát, `issuing_layer` **hardcode = 8** trong mọi run. Đọc lại protocol §6.4 + spec gốc §6.1: emission là *"a capacity the loop exercises from many points"*, *"belongs to no single layer and is available to all"*, và là **tấm gương cấu trúc của GLOB-MOD** — field **giáng vào** `process` như nền, emission **phóng ra** từ đó (§6.1). §9 chủ định `issuing_layer` của *từng* emission, truy được về layer phát. Mở seam đúng theo đối xứng đó: `LayerSpec.process(input, field, emit)`; `runLayer` **bind issuing-layer = spec.index** (layer không tự khai issuer), **buffer** các emission layer khai rồi giao lại cho **một sink `emit` duy nhất của driver** ghi (layer **không bao giờ** chạm `[event]`). Giờ bất kỳ layer nào cũng có thể phát T2 probe / T3 query / T5 test / T6 model-test và được truy về đúng issuer. **Giữ honest scope:** host script tối thiểu **không** drive emission per-layer (không có region sống) → hành động duy nhất vẫn là response cuối ở T8 — *afford* năng lực, **không bịa** hành vi. **8 test mới (227 tổng), tsc sạch.** E2E: T5 phát → dòng `@T5 ↔`; host tối thiểu vẫn chỉ `@T8`.

---

### — feat: self crystallization như một state transition được kiểm chứng (§7)
**Commit:** `60a6696`

T2 đã phân loại agency (SELF_WRITTEN/ENV_PUSHED/UNDECIDED) nhưng chưa ghi **crystallization của self** — hành vi §7 — như một chuyển-trạng-thái kiểm được từ trace. Bổ khuyết: ghi **đúng mặt chữ §7** = *cái ACT vẽ ranh giới self/môi trường* tại T2 của cycle-0, **không** ghi self bền/stable (ghi giá trị stable sẽ gián tiếp khẳng định tính continue của self — điều §7 cấm). Cơ chế: T2 phát `crystallized` **chỉ ở lần chạy đầu** (`cyclesRun === 0`; T2 phục hồi mang `cyclesRun` tích luỹ → không tái phát — recovery *nối lại* một self-line, không tái-crystallize); cycle ghi **một** dòng `[event]` activityKind `crystallization` (lean: `datumId`+`cycleMark`+`t`, **không nhúng datum** — nên nó khẳng định *act*, không phải self bền). §13.4 kiểm: crystallization **một lần** và **tại cycle-0** → `partial` (continuity vẫn chỉ bên-thứ-ba quy được); >1 lần hoặc ≠cycle-0 → `fail`. Thêm form serialize/deserialize + render inspector. **9 test mới (223 tổng), tsc sạch.** E2E: đúng 1 crystallization ở cycle-0, §13.4 "crystallized once at cycle-0 … no persistent self is asserted".

---

### — feat: schema versioning — self-describing [event] log across schema changes
**Commit:** `8f20041`

Miền `provenance` đổi 3→5 ở v0.3.2, mà `[event]` bất biến (bản ghi cũ không sửa được), nên log trải qua đổi schema phải **tự mô tả**. Vá hai lỗ hổng: (1) `SCHEMA_VERSION` (=2, khai ở decisions) theo dõi schema store — đổi provenance 3→5 là version 1→2; (2) **mỗi dòng `[event]` được đóng dấu `schemaVersion`** viết dưới, **nằm trong hash-chain** (chống-giả-mạo) — reader diễn giải từng bản ghi theo version của nó, một log có thể chứa nhiều version sau một lần đổi. DIL-CLAIM `tagSchema` giờ lấy từ `SCHEMA_VERSION` (trước là hằng `1` stale, không bump khi Bước 3 đổi miền provenance). Claim-check **tiến hoá mềm (policy A)**: substrate stamp schema **cũ hơn** → chấp nhận + advance claim; schema **mới hơn** → từ chối (DIL cũ không ghi an toàn được); `protocol`/`layout` vẫn khớp tuyệt đối. 3 test mới (218 tổng), tsc sạch.

---

### — docs: declare EVENT_SYNC_POLICY (write-through fsync)
**Commit:** `293416c`

Khép đầu mối fsync: biến "residual" thành **lựa chọn DECIDE@IMPL khai báo** (kỷ luật dự án — mọi lựa chọn biểu diễn phải truy được về một khai báo). Sink fsync mỗi record (write-through) nên không mất gì khi crash — mặc định an toàn; gộp fsync/cycle dưới nhật ký dày là tuning throughput deployment-open, cố ý không build ở đây. Không đổi hành vi. 215 test, tsc sạch.

---

### — docs: consolidate AGENTS.md + README to v0.3.2 — migration complete (Bước 7)
**Commit:** `3364d09`

Bước cuối của migrate v0.2 → **v0.3.2 (hoàn tất)**. AGENTS.md: provenance là đồ thị 5-state (không còn chuỗi prior/running/scar); path đọc từ `[event]`, không từ tag (đã bỏ `layer_trace`); `[event]` là nhật ký dòng-hoạt-động (layer-exit/provenance/emission, mỗi emission mang `issuing_layer`); timestamp là wall-clock host, tách khỏi cycle-mark; respond là năng lực emission ngang (§6.4); thêm tag H vào danh sách DECIDE@IMPL. README: Status → migrated to v0.3.2, 215 test; store section viết lại (SQLite `[data]` trên chất nền requisition, `[event]` nhật ký hoạt động, provenance graph, timestamp wall-clock); quick-start sang đường **bền/requisition** (host.store.root, không tiêm store, auditor độc lập đọc từ đĩa); mục Deferred **Empty** (nội dung cũ đã ship), ghi rõ residual trung thực (cạnh scar-reentry có sẵn nhưng host tối thiểu chưa chạm điều kiện — emergence-by-condition, không phải chưa build). **Verify cuối:** tsc sạch, 215/215 test; daemon bền E2E (requisition + SQLite + JSONL trên đĩa) → auditor độc lập chấm **6 pass / 1 partial / 0 fail** với mọi §13 phản ánh v0.3.2. **Danh sách 7 tag DECIDE@IMPL (A–H) đều đã khai.**

---

### — feat: forward-building §6.2 + tag H — simulated/projected exercised (Bước 6)
**Commits:** `1c2d805` (6a on-ramps + tag H), `08ff982` (6b–d loop + appraisal + tests)

§6.2 forward-building, theo nguyên tắc tác giả chốt: **ta dựng con đường (cạnh + điều kiện lên cạnh), dữ liệu chạy đường nào là do *tình huống*** — hành trình emergent, không script. **6a:** khai DECIDE@IMPL **tag H** (`H_COUNT` số situation/cycle — trần, không quota; `FIT_MEASURE` = độ nhất quán với `[data]`, verdict-free, blend, *trên* appraisal nên INV-8 giữ), thêm on-ramp `toSimulated`/`toProjected` (validate cạnh §9). **6b–d:** sau T5, khi store có **vật liệu** (entity đã tích confidence) datum đi `running→simulated` (dựng ≤H_COUNT situation) `→projected` (cast = `Expectation.predicted`); fit = confidence, blend chọn; projected vào appraisal như InfoUnit **chưa va chạm** (§6.4, không thêm resistance). Return khớp → `projected→running`; va → `projected→scar`; datum không vật liệu → `running→scar` (reflex, §5/§8.7); cold start không forward-build. **`simulated`/`projected` giờ được đi tới thật, emergent.** §13.6 vẫn xanh, E2E 6 pass / 1 partial / 0 fail. 7 test mới (215 tổng), tsc sạch.

---

### — docs: fix ring diagram — INVARIANTS is the innermost ring
**Commit:** `c53e731`

Sơ đồ vòng ở CONTEXT.md §3 (và README.md) vẽ EXPERIENCE STORE trong cùng (nằm *trong* INVARIANTS), mâu thuẫn với "build from the inside out" + phần chữ "Invariants (innermost law)... write first" + thứ tự build thật (invariants stage 2 trước store stage 3; `store/tags.ts` import `LayerIndex` từ invariants). Đảo hai vòng trong cùng → nesting đúng `REQUISITION ⊃ LOOP ⊃ STORE ⊃ INVARIANTS`. Chỉ sửa docs; thứ tự build và code không đổi.

---

### — feat: Mode-B return-not-write — read-only [event] view, §13.5 (Bước 5)
**Commit:** `c78116f`

§8.4 "Mode-B returns; it does not write." Biến thành đảm bảo **ở mức type**: tách `ReadableEventLog` (`all`/`size`/`bySourceId`, **không `append`**) khỏi `EventLog`, và reflection reader giờ nhận `ReadableEventLog` — bên thứ ba đọc log để dựng reading nhưng type không cho ghi. `HostSource` vốn không có store handle (chỉ `next`/`deliver`, kênh E2), nên nguồn Mode-B **cấu trúc-không-thể** chạm `[data]`/`[event]`. §13.5 giờ báo cả hai vế mới: Mode-B không ghi store (structural, như channel separation) + returns **được đăng ký** chứ không để trôi (scar hoặc entity quan sát trong trace — loop chạy mà không đăng ký gì sẽ tụt partial = pure Mode-A). E2E không đổi (6 pass / 1 partial / 0 fail). 3 test mới (208 tổng), tsc sạch.

---

### — feat: §6.4 Emission — Directive, issuing_layer, no-arbiter (Bước 4)
**Commit:** `e9e59f4`

Emission = link 5 như một **năng lực ngang**. Thêm type **`Directive`** (§6.1: `committed_action`, `register` luôn ↔ không bao giờ `=` — INV-2, `issuing_layer`, `built_from`) và dòng **`activityKind:"emission"`** (`recordEmission`) khớp nhật ký Bước 2 — mỗi emission là một dòng `[event]` mang layer phát. `cycle.ts` mô hình **một emission thật/cycle** (response từ appraisal, phát ở cuối meaning-channel → issuing layer T8) qua helper **`emit()`** mà bất kỳ layer nào **có thể** gọi; **không arbiter** nội bộ — xung đột va chạm thành ResistEvent. **Phạm vi trung thực** (theo tác giả): emission *thật* chỉ có với host thật; probe/query/test theo layer là năng lực kiến trúc đỡ, không phải hành vi bịa khi không region nào nhận. §13.3 giờ verify mỗi emission mang register ↔ + issuing layer 1–8 + báo no-arbiter; serialize/deserialize + inspector xử lý form emission. E2E: 12 emission/12 cycle, vẫn 6 pass / 1 partial / 0 fail. 3 test mới (205 tổng), tsc sạch.

---

### — feat: provenance state graph — 5 states, 11 edges, §13.6 edge check (Bước 3)
**Commit:** `7798535`

v0.3.2 §9: provenance là **đồ thị có hướng**, không phải chuỗi. Thêm `simulated`/`projected` vào type `Provenance` và **tập 11 cạnh** (`PROVENANCE_EDGES`) làm nguồn sự thật, kèm `isProvenanceEdge`/`assertProvenanceEdge`. `prior` là **cửa vào một chiều** (không cạnh nào trỏ tới); `running/simulated/projected/scar` tuần hoàn không có trạng thái kết thúc. `toRunning`/`toScar` validate qua tập cạnh (`toScar` đến được từ `running` HOẶC `projected`; đều đòi collision). Checker §13.6 đọc các dòng `provenance` trong `[event]`, **fail** nếu có bước không phải cạnh, hoặc một datum vào `prior` quá một lần. **Phạm vi: đây là *luật*** — `simulated`/`projected` chưa được *đi tới*; loop chạy vẫn `prior→running→scar` (tập con hợp lệ), exercise forward-state là Bước 6. E2E vẫn 6 pass / 1 partial / 0 fail. 4 test mới (202 tổng), tsc sạch.

---

### — fix: [event] timestamp is the host wall-clock, separate from cycle
**Commit:** `575258b`

Driver tối thiểu trước đây stamp `timestamp` bằng **số cycle** — trùng `cycleMark` và vô dụng cho audit. Giờ tách hai: `cycleMark` giữ số cycle, `timestamp` là **đồng hồ server của host** (epoch-ms) lúc ghi event, để auditor **so sánh và đồng bộ** diễn biến của datum liên-event, liên-host. Thêm seam `now()` trên `CycleDeps`/`DaemonDeps` (requisition đồng hồ host; mặc định `Date.now()`). `cycle.ts` stamp mọi dòng `[event]` (layer-exit/provenance/scar/cycle-seal + timestamp lúc admit) bằng một lần đọc wall-clock/cycle. Lưu epoch-ms (chính xác, sắp xếp được, không lệ thuộc múi giờ để sync liên-host); `displayName` render `[yyyyMMdd]_[hh:mm:ss]` UTC, inspector hiện `HH:mm:ss` trên dòng lean. 198 test, tsc sạch.

---

### — feat: [event] as the datum's activity journal; path read from it (Bước 2, §9)
**Commit:** `d117f6d`

§9 "mịn" (tác giả chốt): mỗi biến động của datum là **một dòng `[event]`**, ghi khi xảy ra — "nó chỉ là log". Vì §9 nói *"an activity record is trace, not experience"*, đỉnh chỉ hai kind: `scar` (kinh nghiệm — self học **chỉ** từ đây) vs `activity` (ô trace); transition là một `activityKind` dưới `activity`, không phải kind thứ ba: `cycle-seal` (record niêm phong cycle + datum + anchor), `layer-exit` (nhẹ: datumId + layer), `provenance` (nhẹ: datumId + from→to). **Bỏ `TaggedDatum.trace` + type `LayerTrace`** (tag chỉ đặt tên hiện tại — §9); `stampLayer` chỉ cập nhật floor-tag. Path đọc từ các dòng `layer-exit` trong `[event]`, keyed theo `datumId` (= khoá `[data]`; dọn đường Bước 6 đếm vòng). `cycle.ts` ghi `prior→running` + 8 layer-exit + `running→scar` khi xảy ra; §13.3 tái dựng T1→T8 từ đó, không từ tag. Serialize/deserialize thành union theo `form`; inspector render từng kind. E2E: run bền 12 cycle giờ ghi **152 dòng `[event]`** (trước 33), conformance vẫn 6 pass / 1 partial / 0 fail đọc từ đĩa. 198 test, tsc sạch.

---

### — feat: wire requisition into daemon.start() — durable daemon (Bước 1.5d2)
**Commit:** `15bdbb7`

`daemon.start()` giờ áp luật store lên host khi khởi động: sau khi gate qualify, nếu `host.store.root` có → **requisition** chất nền (claim + `[data]`/`[event]`/`commits` bền + rà-soát bộ nhớ host thành `prior`), rồi dựng cycle trên các store bền đó; không có chất nền → lùi về store in-memory tiêm vào (test/throwaway). Dời việc dựng store/cycle/recovery vào `start()`. `DaemonDeps.data/events` thành tuỳ chọn; `Daemon` thêm `requisitionReport()` (admitted/rejected) và `close()` (giải phóng handle chất nền). Đường test cũ (root vắng = fixture) không đổi. 2 test daemon-bền mới chứng minh: admit `prior` khi khởi động, `[event]` xuống đĩa + chain verify, log resume và tiếp tục lớn qua restart (INV-5, không roll back). **Bước 1.5 khép** — verify E2E: daemon bền chạy 12 cycle, auditor độc lập đọc `[event]` từ đĩa chấm 6 pass / 1 partial / 0 fail. 197 test, tsc sạch.

---

### — feat: requisition orchestration + scan/admit-as-prior (Bước 1.5d1)
**Commit:** `09af31e`

Thủ tục áp-luật-khi-khởi-động, dạng hàm độc lập: `requisition(host)` claim chất nền (DIL-CLAIM), bind các store bền DIL cai trị (`[data]` SQLite dưới `memory/`, `[event]` JSONL bền dưới `event-log/`, commit DAG dưới `commits/`), rồi **rà soát bộ nhớ có sẵn của host** và ép mọi item qua tagging-gate — kiểm duyệt + đóng dấu `prior` — trước khi vào `[data]`. Không gì vào mà chưa tag (không cửa hông); item không tag hợp lệ được thì bị từ chối + báo cáo, không tuồn lén. `HostDeclaration.store` thêm seam `preexisting` (host khai *chỗ* nội dung; DIL sở hữu việc đóng dấu). Additive — daemon vẫn dùng store in-memory tiêm vào; nối `requisition` vào `daemon.start()` là sub-step kế. 5 test mới (195 tổng), tsc sạch.

---

### — feat: durable [event] log, disk = source of truth (Bước 1.5c)
**Commit:** `ac33e1b`

Nguồn-sự-thật của `[event]` chuyển sang chất nền. Thêm `deserializeEventRecord` (đảo ngược của `serializeEventRecord`, **không mất thông tin**) + `readLogRecords(dir)`; `createDurableEventLog(dir)` append vào sink JSONL hash-chain và **đọc (`all`/`bySourceId`) từ đĩa**, RAM chỉ giữ **counter đơn điệu + chain head** — RAM không còn phình vô hạn ("phình vô hạn" fix), và auditor tin log bền được neo chứ không tin RAM. Reopen thì resume counter + chain từ chất nền. Đường per-cycle chỉ `append` + `size()` (O(1)); `all()` là đọc audit-time. `createEventLog` in-memory giữ làm fixture test. 4 test mới (190 tổng), tsc sạch. Sửa kiểu `floorTag` trong `SerializedEventRecord` (`LayerIndex`).

---

### — feat: SQLite-backed [data] store (Bước 1.5b)
**Commit:** `e2facea`

`[data]` (present khả biến, ghi-đè mỗi cycle) có biểu diễn bền trên chất nền: một bảng SQLite dưới `store/memory/` qua **`node:sqlite`** (SQLite dựng sẵn trong Node — đồng bộ khớp interface `DataStore`, zero external dep, không biên dịch native). Một hàng/key, `TaggedDatum` là JSON; upsert giữ rowid ổn định nên `entries()` giữ thứ tự chèn qua các lần cập nhật. `createSqliteDataStore` đứng sau interface `DataStore`; Map in-memory (`createDataStore`) hạ cấp thành fixture test. Khai vào `STORE_REPRESENTATION` (tag F): store-of-record trên chất nền, RAM chỉ cache; deployment có thể đổi engine (vd `better-sqlite3`) sau cùng interface. 4 test mới (186 tổng), tsc sạch.

---

### — feat: substrate claim + DIL-CLAIM (Bước 1.5a)
**Commit:** `ebab045`

Bước 1.5 sub-step (a) của migrate v0.3.2 — nền của nguyên tắc sovereign trong code: host chỉ cung cấp **chất nền lưu trữ thô** (thư mục/phân vùng), DIL **trưng dụng** và áp luật store của mình lên. Thêm `store/substrate.ts`: layout chuẩn `store/{memory,event-log,commits}` và **DIL-CLAIM** (DIL đóng dấu chất nền theo phiên bản luật protocol/tagSchema/layout). `claimSubstrate()` dựng layout + ghi claim khi mới; khi resume thì verify claim khớp và **từ chối** claim lạ/không tương thích/hỏng. Ops vật lý sau seam `Substrate` tiêm được (mặc định `node:fs`). `HostDeclaration.store` thêm `root?` (địa chỉ chất nền; vắng = fixture in-memory). **Chưa** đổi backing `[data]`/`[event]` — non-breaking. 5 test mới (182 tổng), tsc sạch. Chọn `node:sqlite` (dựng sẵn Node 24, đồng bộ, zero external dep) cho `[data]` ở sub-step (b).

---

## [Unreleased] — 2026-07-23

### — feat: drop layer_trace from InfoUnit (v0.3.2 §6.1, MUST)
**Commit:** `2742c71`

Bước 1/7 của migrate v0.3.2. Gỡ trường `layer_trace` khỏi type `InfoUnit` ([loop/types.ts](src/loop/types.ts)) và các literal ở T1/T3 — đây là một MUST của §6.1: trường này lặp lại (trong một type running khả biến) đúng path mà `[event]` đã ghi, và **không layer nào đọc**. Chỉ chạm `InfoUnit`; `TaggedDatum.trace` (được đọc thật) sẽ chuyển sang `[event]` ở Bước 2. Cập nhật các construction `InfoUnit` trong test loop. `tsc` sạch, 177/177 test xanh.

---

### — docs: align CONTEXT with v0.3.2, flag code deltas in README, add parent spec
**Commit:** `015a9af`

CONTEXT.md (định hướng theo luật) đưa thẳng sang ngữ nghĩa v0.3.2: provenance **state-graph** (`prior` là cửa vào một chiều; `running`/`simulated`/`projected`/`scar` tuần hoàn, không trạng thái kết thúc), đường đi đọc từ `[event]` chứ không từ `layer_trace`, emission là **năng lực ngang** (§6.4), và DECIDE@IMPL tag H. README.md (mô tả code đã build — vẫn theo v0.2) giữ nguyên phần tả code cho trung thực, nhưng khôi phục mục **Deferred** (đang ghi "Empty") thành danh sách delta v0.3.2 **chưa migrate**: state-graph provenance, gỡ `layer_trace` khỏi `InfoUnit`, §6.4 Emission + `Directive` + `issuing_layer`, Mode-B "return-not-write", tag H. Track thêm `DIL-en-v6.md` (parent spec mà v0.3.2 §14 trỏ tới).

---

### — docs: point docs to protocol v0.3.2, remove v0.2
**Commit:** `7c1dbf3`

Con trỏ "the law" trong AGENTS.md, CONTEXT.md và README.md đổi từ `DIL-protocol-v0.2.md` sang `DIL-protocol-v0.3.2.md`; bản v0.2 đã xoá. Docs giờ trỏ đúng protocol quy phạm hiện hành. Đây mới là cập nhật con trỏ tài liệu — **code chưa** được đối chiếu với các thay đổi quy phạm của v0.3.2 (gỡ `layer_trace` khỏi `InfoUnit`, hai trạng thái provenance `simulated`/`projected` + đồ thị lifecycle, §6.4 Emission + type `Directive` + `issuing_layer`, Mode-B "return-not-write", tag H).

---

## [Unreleased] — 2026-07-07

### — fix: §13.4 detail is fork-aware
**Commit:** `afa92cd`

Sau recovery, cycle mới hợp lệ đi lại các số cycle cũ — cycle-mark không đơn điệu trong log không tự động là "accrual hỏng": detail của §13.4 giờ hướng auditor đối chiếu commit DAG (fork marker mang `recoveredFrom`). Verdict không đổi (§13.4 partial by design). Tổng duyệt cuối chạy sạch: 177/177 tests; run đa nguồn 6 pass / 1 partial / 0 fail.

---

### — feat: §9 commit/snapshot/recovery — git-style markers, scar rhythm, rollback
**Commit:** `ec8d591`

Mục core cuối cùng. `CommitStore` (`store/commits/`) giữ object kiểu git: content-addressed, write-once (`wx`, dedup tự nhiên, sửa file là gãy chính tên nó), marker trỏ parent thành DAG, `HEAD` là ref di động duy nhất. Marker ghim chain head của `[event]`, counters, config đã khai, và địa chỉ nội dung của snapshot **toàn hệ thống** (2-(a)): T2/T5/T6/T7 có `snapshot()/restore()`, GLOB-MOD `restore` (recovery-only), cycle driver (resume + snapshot), `[data]`. Commit tự động sau `COMMIT_EVERY = 9` scars tại ranh giới cycle (nhịp scar theo tác giả; chuỗi êm ả không tự commit — thuộc tính khai báo); `daemon.commit()` là cò thủ công ngoài loop. Recovery (`recoverFrom`) khôi phục trọn state đã tích lũy (INV-5 nguyên vẹn) + đóng **fork marker** (`parent = recoveredFrom`, đúng ngữ nghĩa nhánh git); `[event]` log **không bao giờ roll** — ghi xuyên qua recovery. Retention: marker không bao giờ prune; payload `all`, sàn `MIN_SNAPSHOTS_RETAINED = 9`. 6 test mới, gồm chứng minh hành vi (expectation khôi phục dự đoán đúng — không scar giả) và log-sống-sót-qua-rollback. 177 tests. **Danh sách Deferred giờ TRỐNG.**

---

### — docs: layout — one parent root `store/{memory,event-log,commits}`
**Commit:** `dcd471e`

Wrapped the three persistence directories under one parent named after the ring itself (§3: the two *store* kinds): `store/memory/` (nơi duy nhất rollback ghi đè), `store/event-log/`, `store/commits/`. Một footprint duy nhất; ranh giới rollback không đổi.

---

### — docs: layout — event-log/ and commits/ beside memory/, not inside
**Commit:** `de3e312`

The directory boundary is now the rollback boundary: `memory/` holds only `[data]` and restorable working state (the one location recovery rewrites); `event-log/` and `commits/` sit **beside** it, outside the loop's mutable reach — never rolled back. A rollback rewrites `memory/`, keeps recording into `event-log/`, and adds a fork marker to `commits/`; it deletes nothing. Declared in `store/decisions.ts`.

---

### — feat: activity records + daily/size-segmented [event] sink (§9 amendment)
**Commits:** `a1e72fb` (protocol + code), `31cf6dc` (README)

Protocol §9 amended by the author: ResistEvent = atomic unit of **experience**; the log's audit role (E4) now records one **activity record** per cycle (emitted action, observed entities, flow mode; embeds the cycle datum) — *trace, not experience*: no layer learns from it, quiet stretches stay auditable. §13.6 adds contiguous activity coverage; the checker verifies both record kinds and derives resistance/diversity from scars only. The sink becomes a directory of daily segments `event-log-yyyymmdd.jsonl` with declared `MAX_SEGMENT_BYTES = 64 MiB` (`-002` overflow; records never split; the chain continues across segments/restarts). Log-length policy declared: **no maximum** — no record removed, no segment pruned, snapshots never license truncation, append failure halts the loop; archival deployment-open. 171 tests; conformance numbers unchanged (4/3/0 thin, 6/1/0 diverse).

---

### — feat: multi-stream flow — consumption via the meaning-channel (cycle-1+)
**Commit:** `8047324`

Protocol §6's multi-stream implemented as a flow-topology property (cycle-time, no OS concurrency claimed). Cycle-0 stays a direct hand-off pipeline; from cycle-1 every layer publishes on the meaning-channel and each consumer **reads** its declared dependency set (consumption, not dispatch; INV-3 guarded per read). Fan-out real (T5's one output read by both T6 and T7); T6 declares `consumes [2,5]` and reads T2 itself, fixing the driver-smuggled `envPushed`; unpublished dependency → `MultiStreamError`. Mode recorded as the `flow` open tag; §13.3 verifies it against the cycle-mark and fails on contradiction. `MULTI_STREAM_SCHEDULE` declared. 8 new tests (167 total). Deferred list is now a single item: §9 full-system commit/snapshot/recovery.

---

### — feat: tamper-evidence — sha256 hash chain over the [event] sink
**Commits:** `aa158e4` (chain + sink), `dbe4cb8` (README)

Each persisted JSONL line is chained (`seq` + `prev` + sha256 hash over the fixed-order record); `verifyJsonlSink` detects any altered, removed, inserted, or reordered line at the break point; the chain resumes across restarts, refuses to open on a corrupt tail, and exposes `head()` for external anchoring. Honest scope declared (`EVENT_TAMPER_EVIDENCE`): detection is relative to a trusted head — anchoring is deployment-open; in-process tampering out of scope; NOT the §9 full-system commit/snapshot, which stays DEFERRED (layer state not yet serializable). node:crypto only, zero new dependencies. 8 new tests (159 total), verified on real bytes (one-byte tamper → `content break` at line 0).

---

### — feat: precondition gate probes E3/E4 — evidence-graded verdicts
**Commit:** `eeff8e7`

Each gate verdict now carries a basis: `probed` (the gate exercised a host-declared handle — StoreProbe marker round-trip for E3/P(b), TraceProbe marker read-back for E4) or `declared` (requisition's designed mechanism, graded honestly). Evidence beats claim: a failing/throwing probe fails a true declaration; a negative declaration is not overruled by a working probe. E1/E2/P(a)/P(c) stay declaration-based with declared reasons (E2: idle is the default — a silent probe window proves nothing; P(c): testing self-wipe means inducing a mismatch, i.e. running). §13.2 surfaces probed/declared counts. 151 tests.

---

### — docs: README — split open items into deferred vs deployment-open
**Commit:** `9b7ed8d`

The "Deferred" section mixed two kinds §12 itself distinguishes: unbuilt core work (tamper-evidence, multi-stream) versus deliberately-open deployment declarations (Mode-B liveness/tag D, the reflection reader/tag E, the open-tag registry/tag F). Split into two subsections so a deployment property is never again misread as unfinished work.

---

## [Unreleased] — 2026-07-06

### — feat: reflection mechanism — read collision into coordinates (tag E)
**Commits:** `c40f50a` (mechanism), `560389b` (README)

Wired tag E (§8.4): a third party reads a recorded collision out of the `[event]` log into coordinates (`collisionCoordinates`/`formReading` — fabrication about a non-existent collision is refused) and returns it through a declared T3 channel (`reflectionSignal` + `reflectionTransducer`), classified ENV_PUSHED. The coordinate system is the `[event]` log itself; no parallel channel, no self-reflection faculty; who the reader is stays deployment-open like tag D. `REFLECTION_MECHANISM` no longer DEFERRED; §13.5 now passes on runs whose traces show diverse sources (diverse run: 6 pass / 1 partial — the remainder is §13.4 Self, partial by design). 144 tests.

---

## [Unreleased] — 2026-07-05

### — docs: README — Mode-B liveness is a deployment property
**Commit:** `177b6a0`

Corrected the Deferred bullet that misframed "Live Mode-B" as unbuilt machinery. The Mode-B seam (`HostSource`) is built and declared (tag D); an Other is a positional status, not a kind — one channel carries any number of Others, so no per-Other source file exists to be written. What stays open is *deliberately* open per protocol §12: which live Other a deployment plugs in. The honest residual: the shipped scripted **test fixture** yields fixed, replayable (deceleration-grade, §8.3) resistance.

---

### — docs: README — fix blockquote lead-in, qualify audit-ready claim
**Commit:** `edbc4bf`

Blockquote lead-in corrected from "the two normative documents" (three bullets, only one normative) to "Read this alongside:", keeping the normative annotation on the protocol bullet only. Line 1's unconditional "audit-ready" scoped to the `[event]` trail, durable only when backed by the JSONL file sink. Raw sink bytes verified on disk (fixed-order tags, ≥3 open tags incl `domain`, full layer_trace) via a temporary script, deleted after the run.

---

## [Unreleased] — 2026-06-30

### 18:05 — docs: README updated for evidence-based checker + durable sink
**Commit:** `d396a08`

Status reports the real 4 pass / 3 partial / 0 fail of a short run (honest partials explained); Quick start drops the removed `diversityWired` flag and adds a JSONL file-sink example; the store section documents durability vs tamper-evidence; Deferred lists tamper-evidence honestly.

---

### 17:55 — fix: durable append-only JSONL sink for the [event] log (ISSUE 3)
**Commit:** `5e1a451`

Added an `EventSink` interface (only method: `write` — no update/delete/truncate by construction) and a JSONL file sink (`node:fs`, append mode, one immutable fsynced line per record, tags serialized in fixed order). `createEventLog` gains an optional sink and mirrors every appended record; in-memory stays the default. Declared `EVENT_DURABILITY` in `store/decisions.ts`. Durability only — tamper-evidence (content-addressed/hash-chained markers) stays deferred, not faked. Tests: survive reopen, no mutation surface, ordered round-trip.

---

### 17:45 — fix: conformance checker derives diversity from evidence (ISSUE 2)
**Commit:** `fa23f07`

Removed the `diversityWired`/`diversitySignal`/`reflectionWired` self-attestation flags — a criterion satisfied by the caller's claim is not a measurement. Criterion 7 (§13.7) is now derived from the `[event]` log's source_id distribution over a declared window (enough evidence + diverse → pass; single-source collapse → fail; too thin → partial, never a false pass). Criterion 5's reflection status reads from `REFLECTION_MECHANISM`. Declared `CONFORMANCE_DIVERSITY_WINDOW=8` / `CONFORMANCE_MIN_DISTINCT_SOURCES=2` in `conformance/decisions.ts` as tunable, not-derived. Result: a thin run scores 4/3/0; a genuinely diverse run scores 5/2/0.

---

### 17:35 — docs: add README
**Commit:** `a915a70`

Added a project README: the `host + self = agent` equation and the reign-not-rule principle, the four concentric rings mapped to `src/` directories, the six build stages with their fixed checks, install/test commands, an end-to-end quick-start (daemon + inspector + conformance), the `[data]`/`[event]` store and tag schema, the declared DECIDE@IMPL choices, and an honest list of deferred items.

---

### 17:20 — feat: conformance checker — the seven §13 criteria (stage 6)
**Commit:** `b284ced`

`checkConformance` reads the `[event]` log (the one trusted trace) plus observable facts (gate outcome, diversity signal) and scores each §13 criterion into a per-criterion pass/partial/fail/unverifiable table; `renderConformance` prints it. Deliberately honest: criterion 4 (Self) is PARTIAL because self-continuity is attributable only by a third party (§7); criterion 5 (Resistance) is PARTIAL while reflection is DEFERRED (§8.4); an empty log is unverifiable, never passed. Verified end-to-end over a real daemon run (5 pass, 2 partial, 0 fail). 8 tests (127 total). **Stage 6 complete — the build order is finished.**

---

### 17:00 — feat: runtime daemon — continuous run (stage 5)
**Commit:** `1c962cb`

Wired the loop as a long-lived daemon (CONTEXT.md §4). `createDaemon` holds **one** persistent cycle instance and drives it over a `HostSource`, so state accrues across cycles (INV-5) and the causal line is unbroken — the self is what occurs while it runs, with no internal continuity claim. Startup is precondition-gated (non-qualifying host → clean non-start). Added the requisition ring `src/runtime/`: `HostSource` + scripted source, the diversity-loss monitor (§11, conformance criterion 7), and the daemon. Collisions are now sourced by entity so diversity is measurable. Declared tag D (live Mode-B = host source) as the real brake replacing the static anchor; tag E (reflection) declared DEFERRED; diversity thresholds tunable. End-to-end verified (5-cycle run records value-mismatch + absence scars). 7 tests (119 total). **Stage 5 complete.**

---

### 16:40 — feat: cycle driver — one full loop pass (stage 4e, stage 4 complete)
**Commit:** `4f3dfbe`

`createCycle`/`run` drives one pass T1→T8 single-threaded (cycle-0), threading a cycle datum through every layer so it accrues a floor-tag and trace entry at each (trace `[1,1..8]`, floor-tag 8). Runs the appraisal step (INV-8) under the cycle's GLOB-MOD context (§8.5), produces a response that feeds back as the next emission (INV-1), records held collisions as scars in the `[event]` log (the event inheriting the cycle datum's `domain`), and advances GLOB-MOD to N+1 (INV-7). Declared the Mode-A appraisal anchor as static (tag C) with the honest §8.3 caveat; live Mode-B (tag D) deferred to stage 5. Added `appraisal.ts`. 8 tests (112 total). **Stage 4 complete** — the loop runs one cycle correctly.

---

### 16:20 — feat: layers T6, T7, T8 (stage 4d, part 3 — all eight layers)
**Commit:** `3837e07`

T6 (Other-Model Synthesis) accrues per-entity independence evidence (resistance met, env-pushed), non-zero only under Mode-B, degenerating under Mode-A. T7 (Absence Registration) registers an expected entity's failure to return as a signed-negative PredErr (observed null, signed "-"), accruing expected entities (INV-5). T8 (Multi-Entity Abstraction) builds RelValue only when N≥2 (ranked by resistance) and passes through Other↔Other SocialEdges; asserts its output is a correlation, never an identity (T8-INV / INV-2). 8 tests (104 total). All eight layers T1–T8 now exist.

---

### 16:05 — feat: layers T3, T4, T5 (stage 4d, part 2)
**Commit:** `ce32db1`

T3 (Channel Ingestion) transduces signals into typed InfoUnits, keeping info-type and physical channel distinct (per-channel transducer is pluggable DECIDE@IMPL). T4 (Context Binding) binds to `entity_id` or STRANGER via a pluggable resolver. T5 (Temporal Expectation) builds a per-entity Expectation and emits a signed PredErr — where resistance becomes information — under the declared persistence law; state accrues per entity (INV-5), confidence ramps over `SUFFICIENT_RECURRENCE`, and PredErr falls to zero with repetition against a stable entity (C2). Declared tag-B thresholds (`BASELINE_WINDOW=16`, `SUFFICIENT_RECURRENCE=3`) openly as tunable. 8 tests (96 total).

---

### 15:50 — feat: layers T1 and T2 (stage 4d, part 1)
**Commit:** `604317e`

T1 (Activity-Environment Confirmation) confirms the root reference frame, no self/env line. T2 (Agency Differentiation) draws the agency line across cycles: UNDECIDED until `STABILITY_THRESHOLD` cycles accrue, then SELF_WRITTEN vs ENV_PUSHED by matching recent emissions. Where the self crystallizes (§7); no self-continuity claimed. State accrues (INV-5); once stable nothing leaves UNDECIDED (INV-6 postcondition). Declared tag-B thresholds (`MATCHING_WINDOW=8`, `STABILITY_THRESHOLD=3`) openly as tunable starting values, not derived constants. 8 tests (88 total).

---

### 15:35 — feat: layer scaffold + meaning-channel + topology (stage 4c)
**Commit:** `1f6030f`

The uniform harness T1–T8 plug into, no layer logic yet. `LayerSpec` fixes the In/Out/Pre/Post contract; `runLayer` runs pre→process→post, asserts INV-4 (ref_frame≠null) on emitted InfoUnits, and stamps the floor-tag/layer_trace. `validateLayerSpec` enforces INV-3 at registration. The meaning-channel (up) guards reads by INV-3, separate from the modulatory field (down). `topology.ts` gives the canonical T1→T8→T1 edges and validates closure (INV-1). 10 stub-driven tests (80 total): a datum traverses leaving a floor-tag at each layer; halts on INV-3/INV-4/INV-1.

---

### 15:20 — feat: GLOB-MOD modulatory field (stage 4b)
**Commit:** `c218100`

The modulatory field (INV-7) as a double-buffered `ModField`: `createGlobMod` / `current` / `contribute` / `advance`. Update law (option A, declared): a convex per-key weighted average of a cycle's contributions, untouched keys carrying over, effect at N+1. Guarantees: `contribute()` never changes the active field (within-cycle immutable; `advance` routes through `assertGlobModUpdate`), and the convex blend keeps the field within its contributions' range — no runaway, no gain cap, no inertia constant invented. 9 tests including a 50-cycle randomized no-runaway check (70 total).

---

### 15:05 — feat: loop shared types §6.1 (stage 4a)
**Commit:** `8620c11`

First slice of the loop. Defined the §6.1 shared types (`RefFrame`, `Signal`, `InfoUnit`, `ActivityEnvironment`, `Expectation`, `PredErr`, `OtherModel`, `RelValue`, `SocialEdge`, `ModField`, `Appraisal`) in `src/loop/`. **INV-4 enforced at the type level**: `InfoUnit.ref_frame` is non-nullable, so a Signal (no frame) is not an InfoUnit. Reconciled with inner rings — the loop borrows `LayerIndex`/`AgencyTag` from invariants and `LayerTrace`/`ResistEvent`/`MismatchKind` from the store rather than redefining them. Declared DECIDE@IMPL tag A (concrete representations) in `loop/decisions.ts`. 61 tests, including `@ts-expect-error` type-level checks.

---

### 14:50 — feat: read-only inspector for [data] and [event]
**Commit:** `784dca0`

Added `inspectData` and `inspectEventLog`: a read-only human-readable view of the store using the `displayName` projection, so a person can see each item's tags on access. Read-only by construction (calls only read methods, never mutates); added a read-only `entries()` enumeration to `DataStore`. Rendering complete and tested; live-daemon wiring is stage 5. 56 tests.

---

### 14:35 — feat: displayName — derived tag→name projection
**Commit:** `35efb4a`

Added `displayName(datum)` and `eventDisplayName(record)`: a human-readable name **computed from** a datum's tags, not a place tags live. Tags stay structured properties; the name is derived on demand, so the updatable floor-tag and advancing provenance never force a rename, and keyed open tags render as `key:value` (filterable, not lossy positions). Store-kind prefix omitted — kind is carried by location. Declared the planned file-backed layout (`memory/data`, `memory/event-log`) in `decisions.ts`. 52 tests.

---

### 14:20 — feat: [event] record inherits its tags from the scar it traced
**Commit:** `343d24b`

An `[event]` record now embeds the whole `scar` `[data]` datum rather than re-stating a tag subset, inheriting its four fixed tags, ≥3 open tags (including `domain`), and `layer_trace`. So an `[event]` record carries the same minimum seven tags as any datum, plus the anchor, with no tag drift. `EventRecord` is now `{ event, scar, anchor }`; new `recordScar()` requires provenance `scar` (only collision-and-hold reaches `[event]`) and throws `EventRecordError` otherwise. New tests assert tag inheritance and non-scar rejection. 47 tests.

---

### 14:05 — feat: floor-tag is an updatable slot; add separate layer_trace
**Commit:** `376da4f`

Reconciled floor-tag semantics. The floor-tag is a single slot each layer **overwrites** to the layer just exited ("where is it now"); the four fixed slots are never stripped or reordered, but their values advance under defined rules. The full path lives in a separate `layer_trace` (§6.1), appended at each layer and read for audit ("where has it been"). Code: `TaggedDatum` gains `trace: LayerTrace`; the tagging-gate seeds it; new `stampLayer` primitive overwrites floor-tag + appends to trace. Fixed the imprecise "never overwritten" / "leaving a floor-tag at each layer" wording across protocol §9/§13.6, AGENTS.md, CONTEXT.md. 45 tests.

---

### 13:50 — feat: require at least three open tags per datum
**Commit:** `2d78737`

Protocol §9 now requires every datum to carry at least three open tags, one being `domain`, each describing a real dimension. Reconciled the earlier anti-quota wording: the minimum is a **floor on honest description**, not a quota to pad — a tag that does not describe the datum still fabricates data and is forbidden. Updated §9 (open layer + discipline) and conformance §13.6. Enforced via `MIN_OPEN_TAGS=3` in `tags.ts`; the gate checks presence/count/verdict structurally, while honest description stays the minter's responsibility and an auditor's read. 42 tests.

---

### 13:35 — docs: fix open-tag discipline; registry is host-declared
**Commit:** `9b71c7a`

Clarified the open-tag layer. Protocol §9 gains an "Open-tag discipline" clause: a key names a descriptive dimension, governed by exactly two rules (keys consistent, never a verdict). The core fixes **no** industry vocabulary and **no** required number of open tags — sufficiency is the deployment's audit needs, and inventing tags to meet a quota would fabricate data. §12 tag F now covers the open-tag registry as industry-specific DECIDE@IMPL. Declared `OPEN_TAG_REGISTRY = free-form` with an empty `OPEN_TAG_DEFINITIONS` slot a real deployment fills; no registry enforcement built.

---

### 13:20 — feat: require mandatory open tag `domain` for auditability
**Commit:** `239a08b`

Protocol §9 correction. The open-tag layer was imprecise: it is now stated that every datum MUST carry at least the open tag `domain` (the data class) so the `[event]` log is auditable by class, while other open tags stay optional and may vary by data type. Updated protocol §9 and conformance §13.6, and enforced the rule at the tagging-gate (`REQUIRED_OPEN_TAG_KEYS` in `tags.ts`); admission now fails when `domain` is missing or empty. `HostDatum.open` is now required. 41 tests.

---

### 13:05 — feat: experience store (tags, gate, [data]/[event], lifecycle, anchor)
**Commit:** `d8f3509`

Stage 3 of the build order. Added the fixed four-tag schema + open tags (`tags.ts`), the `ResistEvent` atomic unit + full field-state context anchor (`resist-event.ts`), the tagging-gate admitting host data only as `prior` with no side door (`tagging-gate.ts`), the append-only deep-frozen read-only `[event]` log (`event-log.ts`), and the mutable `[data]` store with the prior→running→scar lifecycle (`data-store.ts`). DECIDE@IMPL choices declared in `decisions.ts` (tag F: in-memory, source_id/provenance index, store-all, private; tag G: full-field-state anchor per the user's call). Commit/snapshot cadence deferred, left open rather than invented. 13 new smoke cases (40 total).

---

### 12:45 — feat: eight invariant guards (INV-1..INV-8)
**Commit:** `77f3aeb`

Stage 2 of the build order. Each invariant (protocol §5) is a guard that halts via a thrown `InvariantViolation` when a step would violate it — never a returned boolean. Added `violation.ts` (halt signal), provisional minimal `types.ts` (to be reconciled with full shared types in stage 4), and `guards.ts` (the eight guards). No thresholds, no `DECIDE@IMPL` touched. 17 dummy-data smoke cases assert each guard both halts a violating step and passes a conforming one (27 tests total).

---

### 12:30 — test: stage-1 smoke test for the precondition gate
**Commit:** `d8cfd56`

Added 10 `node:test` cases over `checkPrecondition` (no runtime dependency; added `@types/node` devDependency for built-in type declarations). Covers each of E1–E4 and P(a/b/c), the E2 void-field threshold, the P(b)=E3 coupling, and that the gate reports every failure rather than short-circuiting. Added `test` script (`tsc && node --test "dist/**/*.test.js"`).

---

### 12:20 — docs: add Vietnamese-only response rule to CLAUDE.md
**Commit:** `7852250`

Added a MUST rule: always respond in Vietnamese-only (English allowed for special phrases/terms).

---

### 12:15 — feat: precondition gate (E1-E4, P(a/b/c))
**Commit:** `f9d03cd`

Stage 1 of the build order. Added `HostDeclaration` (the host's structural self-description) and `checkPrecondition`, which runs all seven static checks and returns either `qualify` or a clean `non-start` with the failing conditions and a reason. No thresholds, no dependency on the loop/store/invariants.

---

### 12:00 — chore: scaffold TypeScript project and update CLAUDE.md
**Commit:** `21e8834`

Initialized dil-core with package.json, tsconfig.json, .gitignore, and src/. Added MUST commit rule to CLAUDE.md.

---
