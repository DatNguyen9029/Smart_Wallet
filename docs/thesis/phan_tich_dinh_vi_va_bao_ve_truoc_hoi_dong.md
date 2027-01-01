# Phân tích định vị và chiến lược bảo vệ trước Hội đồng

> **Câu hỏi cần xử lý:** “Trên thị trường có nhiều ứng dụng giống dự án này rồi, đặc biệt là ghi âm tạo giao dịch trên phần mềm Thu chi MISA. Thế dự án này có gì đặc biệt?”
>
> **Ngày lập:** 27/12/2026  
> **Mục đích:** Tài liệu nội bộ chuẩn bị bảo vệ luận văn; xác định “chốt hạ”, luận điểm bảo vệ, đề xuất bổ sung/cắt bỏ và kịch bản trả lời.  
> **Nguyên tắc bằng chứng:** Chỉ dùng số liệu có thật trong repo và nguồn công khai đã kiểm tra ngày 27/12/2026. Trạng thái hiện tại theo `DECISION_REGISTER.md`: `G1` đã đạt; `G2`/`G3` chưa vượt đầy đủ (chưa thu và gán nhãn đủ 100 clip audio thật); `G4` chưa vượt; `G5` chưa thực hiện. Các kết quả Dev-50 chỉ là kết quả sơ bộ trên ngân hàng câu văn bản, **không phải** kết quả chính thức trên tập Test.

---

## 0. Chốt hạ trong một câu

**Đề tài không cố làm ra một ứng dụng giống MISA hay cạnh tranh ở tính năng “có ghi âm tạo giao dịch”. Đóng góp của đề tài là một quy trình AI hai tầng có kiểm soát cho câu chi tiêu tiếng Việt ngắn, vận hành trong ràng buộc 0 VNĐ/tháng, biết hỏi lại hoặc từ chối thay vì đoán bừa, và được đo lường bằng một giao thức đánh giá tách tầng có thể tái lập.**

Ba ý chốt khi trả lời:

1. **Thừa nhận ngay:** nhập giao dịch bằng giọng nói đã có trên thị trường (Sổ Thu Chi MISA, MoneyLover). Đây không phải điểm mới của đề tài.
2. **Định vị lại:** cái khác nằm ở **quy trình kiểm soát** (LLM chỉ tạo bản nháp; luật tất định xử lý số tiền, từ lóng, ngày/thứ, danh mục; ba nhánh `extract` / `clarify` / `reject`; bắt buộc người dùng xác nhận; chống trùng) và **bằng chứng học thuật** (ablation `B0–B3`, dữ liệu tách người nói, chạy tập Test khóa một lần).
3. **Không nói quá:** không tuyên bố tốt hơn MISA, không nói “duy nhất”, “đầu tiên”, “chính xác 100%”, không nói đã xác minh iOS.

---

## 1. Phân tích câu hỏi Hội đồng

### 1.1. Hội đồng đang hỏi điều gì?

| Lớp câu hỏi | Ẩn ý thực sự | Cách xử lý |
|---|---|---|
| “Trên thị trường có nhiều ứng dụng giống rồi” | Em có nắm thị trường không, hay làm trong phòng thí nghiệm? | Nêu đúng tên, đúng tính năng, có nguồn và ngày truy cập |
| “Đặc biệt là ghi âm tạo giao dịch trên MISA” | Tính năng cốt lõi của em đã có sản phẩm thương mại làm rồi | Thừa nhận, không phản bác; chuyển sang tầng đóng góp khác |
| “Thế dự án này có gì đặc biệt?” | Đóng góp học thuật là gì? Có phải chỉ làm lại? | Trình bày 3 lớp giá trị: kiểm soát kỹ thuật, đo lường học thuật, bối cảnh chi phí/riêng tư |
| Câu hỏi tiếp theo (không nói ra) | Em có định làm app thương mại không? Phạm vi có bị loãng không? | Khẳng định đây là hiện vật nghiên cứu, phạm vi hẹp có chủ đích (`D-04`) |

### 1.2. Cái bẫy cần tránh

- **Bẫy 1:** Cố chứng minh tính năng “ghi âm tạo giao dịch” là độc nhất. Sai rõ ràng vì MISA, MoneyLover đều có.
- **Bẫy 2:** Dìm đối thủ bằng suy đoán: “MISA không xử lý được từ lóng”, “MISA không có cơ chế hỏi lại khi mơ hồ”, “MISA không kiểm soát schema”. Không có tài liệu công khai để khẳng định.
- **Bẫy 3:** Kể một danh sách tính năng thật dài để chứng minh “cũng ngang ngửa”. Càng kể càng lộ việc chạy theo số lượng tính năng và làm loãng trọng tâm AI.
- **Bẫy 4:** Thừa nhận “em làm lại tính năng của MISA” mà không nêu đóng góp học thuật, khiến Hội đồng kết luận đề tài không có tính mới.
- **Bẫy 5:** Tuyên bố kết quả chưa có (Gate 5 chưa chạy, iOS chưa test) như thể đã có.

### 1.3. Nguyên tắc trả lời

1. **Thừa nhận trước, định vị sau:** “Em đồng ý với thầy/cô…” rồi mới nói tiếp.
2. **Nói bằng tầng, không nói bằng cảm tính:** tầng sản phẩm (không mới) → tầng quy trình kỹ thuật (có kiểm soát, minh bạch) → tầng đóng góp học thuật (thiết kế + đánh giá).
3. **Mỗi luận điểm đi kèm bằng chứng và giới hạn:** nói kết quả sơ bộ Dev-50 thì phải nói rõ “sơ bộ, chưa phải Test”; nói 0 VNĐ thì nói rõ “theo gói miễn phí hiện hành, không gắn thẻ”.
4. **Không biết thì nói không có tài liệu công khai:** “Em không tìm thấy công bố công khai về cơ chế này của MISA tại ngày 27/12/2026” thay vì “MISA không làm được”.

---

## 2. Đối thủ đã kiểm chứng và điều cần thừa nhận

### 2.1. Sổ Thu Chi MISA

**Đã xác minh từ nguồn chính thức của MISA (truy cập 27/12/2026):**

- MISA có tính năng **“Ghi chép bằng giọng nói”**, mô tả là kết hợp công nghệ AI, hỗ trợ ghi lại giao dịch mà không cần nhập tay. Tính năng này **chỉ khả dụng cho tài khoản Premium** [S1].
- Luồng sử dụng theo hướng dẫn chính thức: người dùng bấm biểu tượng micro, đọc rõ ràng giao dịch (ví dụ “Đi đám cưới hôm thứ 6 hết 500k”), có thể dừng/tiếp tục thu âm, có thể **chạm tiếp micro để ghi thêm các khoản thu chi mới**; sau khi thu âm có thể **chỉnh sửa từng bản ghi**, rồi **Lưu tất cả hoặc Xóa tất cả**. Hướng dẫn ghi chú hiện chỉ hỗ trợ ghi chép các khoản **thu và chi** [S1].
- Giá gói Premium công bố trên trang chủ MISA: **49.000đ/tháng**, **215.000đ/năm**, **799.000đ không thời hạn** (giá gốc gạch ngang 1.800.000đ) tại thời điểm truy cập [S2]. Quyền lợi Premium gồm không quảng cáo, không giới hạn tài khoản/sổ tiết kiệm/hạn mức chi, không giới hạn chia sẻ và số lần scan hóa đơn [S2].

**Điều cần thừa nhận thẳng thắn:**

- MISA là sản phẩm thương mại hoàn thiện hơn về trải nghiệm tổng thể, thị trường, hệ sinh thái tính năng (scan hóa đơn, chia sẻ sổ, nhiều tiện ích đi kèm).
- Luồng giọng nói của MISA cho phép ghi nhiều khoản trong một phiên thu âm, sửa và lưu tất cả [S1]. Ví Thông Minh hiện chỉ xử lý một giao dịch mỗi câu và từ chối an toàn câu nhiều giao dịch (`MULTIPLE_TRANSACTIONS`). **Không được đóng khung điểm này như ưu thế của dự án**; đó là ranh giới phạm vi và lựa chọn thiết kế an toàn của đề tài.

### 2.2. MoneyLover

**Đã xác minh từ nguồn chính thức (truy cập 27/12/2026):**

- Trang ứng dụng nêu người dùng có thể thêm giao dịch bằng tay, **bằng giọng nói** hoặc chụp hóa đơn [S3].
- Tài liệu hỗ trợ MoneyLover (cập nhật 30/09/2026) mô tả **MoneyLover Assistant**: nhập nội dung như trò chuyện, AI nhận diện số tiền, danh mục và ghi chú [S4]; đồng thời có bài hướng dẫn tạo giao dịch bằng **Siri AI** [S5].

**Kết luận:** nhập giao dịch bằng giọng nói/AI không còn là khoảng trống thị trường. Bất kỳ câu trả lời nào đặt “có giọng nói” làm điểm khác biệt đều sẽ thất bại trước Hội đồng.

### 2.3. Một số sản phẩm mới

- Một số sản phẩm như **Rolly** quảng bá khả năng hiểu tiếng lóng tiền Việt (nguồn là blog tiếp thị của chính Rolly, ngày 13/04/2026, **chưa kiểm chứng độc lập**) [S6]. Vì vậy cũng **không** nên tuyên bố “chỉ đề tài mới xử lý từ lóng tiếng Việt”. Điểm khác biệt phải nằm ở **cách làm minh bạch, có luật tất định, có bằng chứng đo lường**, không nằm ở khẩu hiệu “hiểu tiếng lóng”.

### 2.4. Những điều không thể khẳng định về đối thủ

Không có tài liệu công khai để khẳng định MISA/MoneyLover:

- dùng mô hình gì, có tầng luật tất định hay không;
- có cơ chế `clarify` / `reject` hay không;
- độ chính xác trên câu tiếng Việt khó là bao nhiêu;
- xử lý dữ liệu người dùng ra sao (ngoài chính sách công bố).

Do đó mọi so sánh phải ghi **“không tìm thấy công bố công khai tại thời điểm truy cập”**, không ghi “không có”.

---

## 3. Định vị thực sự của đề tài: ba lớp giá trị

### 3.1. Lớp 1 - Đóng góp kỹ thuật: quy trình AI hai tầng có kiểm soát

Điểm khác biệt không phải “gọi được STT rồi gọi LLM”, mà là **cách kiểm soát đầu ra**:

- **Tách hai adapter** `STTProvider` và `ExtractionProvider` khỏi logic nghiệp vụ để có thể thay nhà cung cấp, kiểm thử độc lập và đánh giá tách tầng (Chương 3, `src/lib/ai/`).
- **LLM chỉ trả JSON theo lược đồ** (`schema_version`), sau đó **Zod kiểm tra phía server**, sai thì thử lại tối đa 1 lần rồi trả lỗi có kiểm soát (`SCHEMA_VALIDATION_FAILED`).
- **Tầng luật tất định bằng TypeScript** là nguồn xử lý chuẩn cho:
  - số tiền nói bằng chữ và từ lóng (`config/lexicon_v1.json`, `src/lib/rules/money-normalizer.ts`);
  - từ lóng trùng đơn vị vật lý → `clarify` (`AMBIGUOUS_SLANG`), không đoán;
  - ngày tương đối và thứ trong tuần theo múi giờ `Asia/Ho_Chi_Minh`; chặn ngày tương lai; ngày mơ hồ để `unknown` (`INV-03`);
  - ánh xạ merchant/keyword có ranh giới từ tiếng Việt, ưu tiên `merchant > keyword`, gắn cờ xung đột (`mapping_conflict`);
  - chuẩn hóa động từ khẩu ngữ trong ghi chú (`note-normalizer.ts`).
- **Ba nhánh kết quả tường minh:** `extract` (đủ dữ kiện tạo bản nháp), `clarify` (thiếu/mơ hồ, hỏi lại), `reject` (ngoài phạm vi, ví dụ nhiều giao dịch).
- **Không tự động lưu:** `INV-01`; route phân tích AI không ghi vào `transactions`; chỉ `POST /api/transactions/confirm` mới ghi, kèm `UNIQUE (user_id, request_id)` (`INV-04`).
- **Riêng tư & phân quyền:** RLS `auth.uid() = user_id`, admin không xem giao dịch cá nhân (`INV-05`, `INV-06`), `ai_logs` không chứa audio/transcript/email/signed URL (`INV-07`), bucket audio private, đồng thuận nghiên cứu A/B tách biệt.

Bằng chứng kiểm thử: các test đơn vị trong `src/lib/rules/__tests__/`, `src/lib/ai/__tests__/`, `src/lib/pwa/__tests__/`, `src/lib/__tests__/`; kết quả `npm run verify:security` (`scripts/verify-rls-and-security.mjs`) và `npm run verify:e2e` (`scripts/verify-api-e2e.mjs`) ghi trong `docs/thesis/chuong_4_trien_khai_kiem_thu.md` (Bảng 4.4, 4.5).

### 3.2. Lớp 2 - Đóng góp học thuật: đo lường được, không chỉ demo

Đây là lớp **quan trọng nhất** khi bảo vệ trước Hội đồng, vì MISA không công bố phương pháp đánh giá cho bài toán này còn luận văn thì có:

- **Thiết kế dữ liệu tách người nói:** 100 clip mục tiêu (10 người × 10 clip; 4 rõ, 3 tự nhiên, 3 khó), 5 người Dev / 5 người Test; ngân hàng câu Dev và Test tách biệt, kiểm tra trùng bằng 4-gram/Jaccard; kèm 50 câu văn bản biên và 20 câu OOS báo cáo riêng (`D-11`, Chương 5 §5.1).
- **Giao thức đánh giá tách tầng:** STT đo WER/CER/Amount Exact-match; trích xuất đo Exact-match tiền/ngày, Precision/Recall/Macro-F1 cho loại/danh mục; an toàn đo `safe-clarification`, `false-extraction`, `false-clarification`; bốn nhóm kết quả đầu-cuối `(a)(b)(c)(d)` không gộp lỗi kỹ thuật vào đúng; không dùng confidence tự khai của LLM (`INV-10`).
- **Ablation `B0–B3`:** đo riêng đóng góp của regex thuần (`B0`), LLM tự do (`B1`), LLM + JSON Schema (`B2`), pipeline đầy đủ (`B3`). Đây là câu trả lời định lượng cho câu hỏi “vậy giá trị của quy trình có kiểm soát là gì?”.
- **Tập Test giữ kín, chạy đúng một lần tại Gate 5** (`--confirm-gate5-freeze`); kết quả Dev-50 chỉ dùng để tinh chỉnh, không thay kết quả Test.
- **Khảo sát người dùng AB/BA** 5–10 tình nguyện viên, cân bằng thứ tự, thống kê mô tả (`docs/USER_STUDY_PROTOCOL.md`).

**Bằng chứng sơ bộ hiện có (phải nói rõ là sơ bộ, trên văn bản Dev-50, chưa phải Test):**

Theo `docs/thesis/chuong_5_khung_thuc_nghiem.md` Bảng 5.1 và `data/eval_results/`:

| Cấu hình trên Dev-50 (văn bản) | Đúng đủ `(a)` | Làm rõ đúng `(b)` | Tiền Exact-match | Danh mục Macro-F1 | OOS-20 từ chối đúng |
|---|---:|---:|---:|---:|---:|
| `B0` Regex thuần | 0/50 (0%) | 6/50 (12%) | 0/44 (0%) | 69,7% | 5/20 (25%) |
| `B1` LLM tự do | 1/50 (2%) | 0/50 (0%) | 38/43 (88,4%) | 19,7% | N/A |
| `B2` LLM + Schema | 24/50 (48%) | 0/50 (0%) | 34/44 (77,3%) | 65,3% | N/A |
| `B3` Pipeline đầy đủ | 44/50 (88%) | 6/50 (12%) | 44/44 (100%) | 100,0% | 20/20 (100%) |

Các con số này cho thấy **tầng kiểm soát tất định + schema + mapping đóng góp định lượng rõ rệt**, nhưng tuyệt đối không được trình bày như kết quả chính thức của luận văn. Khi trả lời phải nói: “Đây là kết quả sơ bộ trên ngân hàng câu văn bản tập Dev; kết quả chính thức sẽ là 50 clip audio thuộc tập Test giữ kín tại Gate 5.”

### 3.3. Lớp 3 - Bối cảnh sản phẩm: 0 VNĐ, PWA, minh bạch

- **Chi phí vận hành 0 VNĐ/tháng, không gắn thẻ, không bật billing** (`D-12`), dùng Cloudflare Workers AI Free + Vercel Hobby + Supabase Free; khi hết quota trả `503 PROVIDER_QUOTA_EXCEEDED`, dừng AI và chuyển sang nhập câu chữ/nhập tay, không tự nâng gói.
- **Một codebase PWA** cho Android Chrome, thiết kế tương thích Safari iOS và trang quản trị PC (chưa xác minh iPhone thật, `D-03`).
- **Minh bạch mã nguồn và quy tắc:** lexicon có phiên bản, prompt/schema có phiên bản, migration SQL, tài liệu quyết định (`DECISION_REGISTER.md`).
- **Kiểm soát dữ liệu cá nhân:** người dùng xác nhận mới lưu; admin không mặc định xem giao dịch; CSV có UTF-8 BOM và chống formula injection (`D-14`).

**Lưu ý khi nói lớp này:** không đặt “miễn phí” đối lập với “MISA thu phí” theo kiểu đánh giá đạo đức hay tuyên bố MISA xấu. Chỉ nói: “Trong bối cảnh đồ án sinh viên và ràng buộc 0 VNĐ, em chứng minh có thể làm được quy trình AI có kiểm soát mà không cần thẻ thanh toán; đổi lại phụ thuộc hạn mức gói miễn phí của bên thứ ba.”

---

## 4. Sáu luận điểm bảo vệ và bằng chứng

| # | Luận điểm | Nội dung ngắn | Bằng chứng trong repo | Giới hạn phải nói kèm |
|---|---|---|---|---|
| 1 | Không cạnh tranh ở tính năng, cạnh tranh ở phương pháp | Thị trường đã có voice-to-transaction; đề tài đóng góp quy trình có kiểm soát và đánh giá tách tầng | Ch.1 §1.2; `D-04`; Ch.5 | Không phủ nhận ưu thế thương mại của MISA/MoneyLover |
| 2 | Luật tất định xử lý đặc thù tiếng Việt thay vì tin LLM | Số tiền nói bằng chữ/từ lóng, ngày/thứ, mapping, ghi chú, chặn đoán mò | `src/lib/rules/`; `config/lexicon_v1.json`; test rules; Dev-50 B3 tiền 44/44, `DEV-026` LLM tính 121.000 → luật sửa 110.000 | Kết quả Dev-50 là sơ bộ, trên văn bản |
| 3 | An toàn dữ liệu tài chính | `extract/clarify/reject`; không tự lưu; bắt buộc xác nhận; chống trùng khi retry | `INV-01`, `INV-04`; route AI không ghi `transactions`; test idempotency; Production trả `201` rồi `200 replay=true` (Ch.4) | Chưa test tải lớn; idempotency đã kiểm trên luồng chuẩn |
| 4 | Riêng tư và phân quyền | RLS, admin không xem giao dịch, `ai_logs` sạch PII, bucket private, consent A/B | `INV-05..07`; `SEC-01..07`; Ch.4 Bảng 4.4; `docs/CONSENT_FORM.md` | Chính sách nhà cung cấp có thể thay đổi; chưa audit bảo mật độc lập |
| 5 | 0 VNĐ/tháng và PWA một mã nguồn | Không thẻ, không billing; suy giảm mềm khi hết quota; Android Chrome thật đã dùng | `D-12`; `P-01/02/06`; `chương 4`; `503 PROVIDER_QUOTA_EXCEEDED` | Phụ thuộc gói miễn phí; iPhone thật chưa xác minh (`D-03`) |
| 6 | Bằng chứng tách tầng, ablation | `B0–B3`, 100 clip speaker-disjoint, 50 biên, 20 OOS, Test chạy 1 lần, AB/BA | Ch.5; `data/sentence_bank_*.csv`; `data/eval_results/`; `TEST_PLAN.md`; `scripts/eval-*.mjs` | Gate 5 chưa chạy; 100 clip chưa thu xong; Dev-50 không thay Test |

---

## 5. Bảng đối chiếu định vị (dùng cho slide 3)

### 5.1. Bản đầy đủ để hiểu và trả lời sâu

| Tiêu chí | Ứng dụng thương mại (Sổ Thu Chi MISA, MoneyLover) | Ví Thông Minh | Ghi chú nguồn |
|---|---|---|---|
| Loại sản phẩm | Ứng dụng thương mại, nhiều tính năng, hệ sinh thái rộng | Hiện vật nghiên cứu + PWA phạm vi hẹp có chủ đích | [S1]–[S5]; `D-04` |
| Nhập bằng giọng nói | Có. MISA: tính năng “Ghi chép bằng giọng nói”, chỉ tài khoản Premium, hỗ trợ thêm nhiều khoản trong phiên, sửa và lưu tất cả. MoneyLover: có giọng nói, AI Assistant, Siri AI | Có; mỗi câu một giao dịch; luôn tạo bản nháp, người dùng xác nhận mới lưu | [S1], [S3]–[S5]; `INV-01` |
| Kiểm soát đầu ra | Không tìm thấy công bố công khai về lược đồ/quy tắc tại ngày truy cập | JSON Schema + Zod + luật tất định; `extract/clarify/reject`; gắn cờ xung đột mapping | [S1] (không có mô tả kỹ thuật); Ch.3 |
| Phương pháp và dữ liệu đánh giá | Không tìm thấy protocol công khai cho bài toán tiếng Việt này | 100 clip speaker-disjoint (mục tiêu), 50 câu biên, 20 OOS, ablation `B0–B3`, Test khóa chạy 1 lần, AB/BA | [S1]–[S5]; `TEST_PLAN.md`; Ch.5 |
| Chi phí | MISA Premium: 49.000đ/tháng, 215.000đ/năm, 799.000đ trọn đời (giá tại ngày truy cập) | 0 VNĐ/tháng theo gói miễn phí hiện hành, không gắn thẻ; có rủi ro quota | [S2]; `D-12`; `P-06` |
| Quyền riêng tư | Theo chính sách của từng nhà cung cấp (không đánh giá trong luận văn) | RLS, admin không xem giao dịch, `ai_logs` sạch PII, bucket private, đồng thuận A/B | `INV-05..07`; `SEC-01..07` |
| Nền tảng và xác minh | Ứng dụng native Android/iOS | PWA một mã nguồn; đã dùng trên Android Chrome thật; **iPhone thật chưa xác minh** | `D-03`; `DEVICE_TEST_LOG.md` |

### 5.2. Bản rút gọn cho slide (không quá 5 dòng)

| | MISA / MoneyLover | Ví Thông Minh |
|---|---|---|
| Có ghi giọng nói? | Có (MISA: chỉ Premium) | Có, trong ứng dụng miễn phí |
| Khác biệt cốt lõi | Sản phẩm thương mại, tối ưu trải nghiệm và hệ sinh thái | Quy trình AI có kiểm soát + đo lường học thuật + 0 VNĐ |
| Kiểm soát đầu ra | Không tìm thấy công bố công khai | Schema + luật tất định + `clarify`/`reject` + bắt buộc xác nhận |
| Bằng chứng đánh giá | Không tìm thấy protocol công khai | Ablation `B0–B3`, 100 clip speaker-disjoint, Test chạy 1 lần |
| Chi phí | Premium từ 49.000đ/tháng | 0 VNĐ/tháng, không gắn thẻ |

**Footnote bắt buộc trên slide:** “Nguồn MISA: hướng dẫn tính năng (15/10/2024) và trang nâng cấp tài khoản, truy cập 27/12/2026. ‘Không tìm thấy công bố công khai’ nghĩa là chưa thấy tài liệu công khai, không khẳng định đối thủ không có.”

**Câu chốt khi trình bày slide 3:** “Em không xin Hội đồng đánh giá đây là sản phẩm thay thế MISA. Em xin đánh giá đây là một quy trình AI có kiểm soát, minh bạch và đo lường được cho bài toán chi tiêu tiếng Việt trong ràng buộc 0 VNĐ.”

---

## 6. Kịch bản trả lời mẫu

### 6.1. Bản ngắn 30–45 giây (dùng khi mới bị hỏi)

“Em đồng ý với Hội đồng: nhập giao dịch bằng giọng nói không còn là tính năng mới trên thị trường. Sổ Thu Chi MISA đã có ghi chép bằng giọng nói cho tài khoản Premium, MoneyLover cũng có. Vì vậy đề tài không đặt mục tiêu cạnh tranh về tính năng hay thay thế các ứng dụng đó.

Đóng góp của đề tài nằm ở ba điểm. Thứ nhất, một quy trình AI hai tầng có kiểm soát cho tiếng Việt: LLM chỉ tạo bản nháp, còn tầng luật tất định xử lý số tiền nói bằng chữ, từ lóng trùng đơn vị, ngày và thứ, ánh xạ danh mục; khi thiếu chắc chắn thì hỏi lại hoặc từ chối chứ không đoán, và bắt buộc người dùng xác nhận trước khi lưu. Thứ hai, hiện thực một PWA vận hành 0 VNĐ/tháng không gắn thẻ, có RLS và nhật ký AI sạch dữ liệu nhạy cảm. Thứ ba, đóng góp học thuật là bộ dữ liệu và giao thức đánh giá tách tầng có ablation B0 đến B3, chạy một lần trên tập Test giữ kín để đo độ chính xác và hành vi an toàn, thay vì chỉ nói ‘AI thông minh’.”

### 6.2. Bản mở rộng 90–120 giây (khi Hội đồng muốn nghe sâu)

“Em xin nói rõ ba lớp. Lớp tính năng thì đúng là không mới: MISA có ghi chép bằng giọng nói, giải pháp của họ thậm chí cho ghi nhiều khoản trong một phiên và chỉnh sửa trước khi lưu; MoneyLover cũng có giọng nói và trợ lý AI. Em không có bằng chứng để nói sản phẩm của em tốt hơn, và em không đặt vấn đề đó.

Lớp thứ hai là quy trình kỹ thuật. Điểm em thiết kế và kiểm chứng là tầng kiểm soát sau khi AI trả kết quả. Ví dụ, LLM có thể tính ‘một trăm mốt’ thành 121.000, nhưng bộ chuẩn hóa tất định của em sửa lại thành 110.000. Câu ‘đổ hai lít xăng’ bị chuyển sang hỏi làm rõ thay vì đoán 200.000. Câu chứa hai giao dịch bị từ chối an toàn. Ngày tương đối và thứ trong tuần được quy đổi phía server theo giờ Việt Nam. Tất cả các luật này đều có kiểm thử đơn vị và nằm trong mã nguồn, không phải hộp đen.

Lớp thứ ba là bằng chứng. Em thiết kế đánh giá tách tầng STT và trích xuất, có bốn cấu hình ablation B0 đến B3, tập Test 50 clip tách người nói và khóa chạy đúng một lần. Trên tập phát triển 50 câu văn bản (44 câu trích xuất và 6 câu hỏi làm rõ), cấu hình đầy đủ đạt 44/50 đúng đủ kèm 6/50 hỏi làm rõ đúng, tiền đúng 44/44, trên tập biên 50 câu đạt 49/50 hành vi đúng, và từ chối đúng 20/20 câu ngoài phạm vi; nhưng em nhấn mạnh đây là kết quả sơ bộ, chưa phải kết quả chính thức vì tập Test và 100 clip audio thật chưa hoàn tất. Đó là giới hạn em ghi rõ trong luận văn.”

### 6.3. Các câu hỏi xoáy tiếp theo và cách trả lời

**Q1. “Vậy khác gì MISA? Có phải em chỉ làm lại tính năng của họ?”**
A: “Về tính năng nhập bằng giọng nói thì đúng là em làm lại một bài toán đã có sản phẩm. Đề tài không nhận là tính năng mới. Cái em làm khác là biến bài toán đó thành một quy trình có kiểm soát, minh bạch từng lớp và đo lường được: chỉ rõ LLM làm gì, luật tất định làm gì, khi nào hỏi lại, khi nào từ chối, đóng góp của từng tầng là bao nhiêu qua ablation, và toàn bộ chạy với chi phí 0 đồng. MISA không công bố các thông tin đó nên em không so sánh trực tiếp, nhưng đó là đóng góp học thuật của luận văn.”

**Q2. “Em có chứng minh được là tốt hơn MISA không?”**
A: “Không ạ. Em không có benchmark cùng điều kiện với MISA, và em không tuyên bố điều đó. Em chỉ khẳng định những gì có bằng chứng trong phạm vi của mình: quy trình chạy được, xử lý an toàn các ca mơ hồ theo luật định trước, kết quả đánh giá tách tầng có thể tái lập. MISA là sản phẩm thương mại hoàn thiện hơn về nhiều mặt; so sánh trực tiếp độ chính xác là ngoài phạm vi và ngoài dữ liệu em có.”

**Q3. “MISA cho ghi nhiều khoản một lúc rồi lưu tất cả, em lại từ chối câu nhiều giao dịch, vậy em kém hơn à?”**
A: “Đúng là luồng của MISA hỗ trợ ghi nhiều khoản trong một phiên. Với đề tài, em chọn phạm vi một giao dịch mỗi câu và xử lý câu nhiều giao dịch bằng cách từ chối an toàn kèm hướng dẫn tách câu. Đây là ranh giới phạm vi có chủ đích để tập trung vào chất lượng trích xuất và an toàn dữ liệu, không phải tuyên bố ưu thế. Hướng phát triển sau luận văn là tách nhiều giao dịch thành danh sách bản nháp.”

**Q4. “Nếu bỏ phần giao diện đi thì đóng góp còn gì?”**
A: “Còn ba thứ. Một là thiết kế quy trình hai tầng có kiểm soát với bộ luật tất định cho tiếng Việt và ba nhánh extract/clarify/reject. Hai là bộ công cụ đánh giá tách tầng kèm ablation B0–B3 và quy trình chống rò rỉ dữ liệu. Ba là kiến trúc PWA 0 VNĐ có bảo mật RLS và nhật ký AI sạch PII. Giao diện chỉ là nơi để người dùng duyệt bản nháp và xác nhận.”

**Q5. “MISA phải mua Premium mới dùng được giọng nói, còn dự án em miễn phí thì có bền không?”**
A: “Hiện tại tất cả thành phần đều chạy trên gói miễn phí không gắn thẻ, theo xác minh ngày 26/12/2026. Nhưng em không tuyên bố miễn phí vĩnh viễn: hạn mức và điều khoản của Cloudflare, Vercel, Supabase có thể thay đổi. Khi hết quota AI, hệ thống dừng gọi AI, trả lỗi có kiểm soát và chuyển người dùng sang nhập câu chữ hoặc nhập tay; tuyệt đối không tự bật billing hay đổi sang nhà cung cấp trả phí.”

**Q6. “Sao không làm app native cho giống MISA?”**
A: “Mục tiêu luận văn là một codebase cho cả Android, iOS và trang quản trị PC trong 12 tuần, không mất phí tài khoản kho ứng dụng. PWA cho phép cài ra màn hình chính, ghi âm bằng MediaRecorder và cập nhật ngay qua HTTPS. Đánh đổi là trải nghiệm native và một số hành vi trên iOS chưa thể xác minh vì em chưa có iPhone thật; em ghi rõ trạng thái này trong luận văn.”

**Q7. “Sao không thêm OCR hóa đơn, liên kết ngân hàng cho bằng người ta?”**
A: “Đó là chủ ý thu hẹp phạm vi. Em đã khóa trọng tâm vào quy trình AI nhập giao dịch bằng giọng nói và đánh giá nó cho kỹ; các tính năng OCR, liên kết ngân hàng, dự báo hay phát hiện bất thường nằm ngoài phạm vi MVP và chỉ ghi ở hướng phát triển. Thêm tính năng trong 12 tuần sẽ làm loãng phần thực nghiệm và rủi ro hơn.”

**Q8. “100 clip, 10 người có ít quá không? Kết quả đâu?”**
A: “Cỡ mẫu 100 clip theo thiết kế 10 người × 10 clip, chia 5 người Dev và 5 người Test tách người nói, phù hợp cho thống kê mô tả trong phạm vi luận văn chứ không đủ để suy rộng cho mọi vùng miền. Về kết quả: hiện mới có kết quả sơ bộ trên ngân hàng câu văn bản tập Dev và các ca OOS; 100 clip audio thật và tập Test giữ kín chưa hoàn tất, nên em chưa báo cáo kết quả chính thức. Luận văn ghi rõ trạng thái này.”

**Q9. “Làm sao chứng minh AI không tự lưu giao dịch?”**
A: “Về thiết kế, hai route phân tích AI không có lệnh ghi vào bảng transactions. Giao dịch chỉ được tạo ở route confirm, sau khi người dùng bấm xác nhận. Route confirm có ràng buộc unique theo cặp user_id và request_id, nên nhấn đúp hoặc gửi lại cùng request_id chỉ trả về bản ghi cũ, không tạo bản ghi thứ hai. Điều này đã có test đơn vị và kiểm thử Production, em có thể demo trực tiếp.”

**Q10. “Vậy dự án có phải là sản phẩm thương mại không?”**
A: “Không ạ. Đây là hiện vật nghiên cứu của một luận văn tốt nghiệp: mục tiêu là chứng minh một thiết kế quy trình AI có kiểm soát cho tiếng Việt, đo lường được trong ràng buộc 0 đồng. Sản phẩm chạy được là phương tiện để lấy bằng chứng, không phải để cạnh tranh thương mại với MISA hay MoneyLover.”

---

## 7. Đề xuất BỔ SUNG (ưu tiên theo thứ tự)

### P0 - Bắt buộc trước buổi bảo vệ

1. **Hoàn tất phần bằng chứng chính thức hoặc báo cáo trung thực trạng thái.** Thu và gán nhãn 100 clip theo thiết kế speaker-disjoint (hoặc giảm mẫu có giải trình theo đúng `AGENTS.md`), chạy `--confirm-gate5-freeze` đúng một lần, điền Bảng 5.2–5.5; chạy khảo sát AB/BA 5–10 người. Nếu không kịp, ghi rõ mục nào chưa có và lý do, tuyệt đối không tự điền số.
2. **Viết lại slide 3 theo khung định vị 3 lớp** thay vì bảng “hơn/kém” tính năng. Bắt buộc có footnote nguồn MISA/MoneyLover kèm ngày truy cập và câu chốt “không tìm thấy công bố công khai”.
3. **Chuẩn bị demo “an toàn” 3 ca:** `clarify` với câu “đổ hai lít xăng”; `reject` với câu hai giao dịch; `extract` với câu khó đã kiểm chứng (“một trăm mốt” hoặc “hôm thứ năm này”). Mỗi ca phải chỉ ra vì sao hệ thống hỏi lại/từ chối thay vì đoán.
4. **Thêm 1 trang “Bản đồ bằng chứng” vào phụ lục bảo vệ:** mỗi câu hỏi dự kiến → bằng chứng → đường dẫn file → trạng thái (đã xác minh / sơ bộ / chưa có).
5. **Rà toàn bộ câu chữ sẽ nói và slide:** loại các từ “duy nhất”, “đầu tiên”, “tốt hơn MISA”, “thay thế”, “chính xác 100%”, “hỗ trợ iOS hoàn toàn”, “0 VNĐ vĩnh viễn”. Thay bằng ngôn ngữ có giới hạn.
6. **Hoàn thiện bằng chứng thiết bị và demo dự phòng:** điền `docs/DEVICE_TEST_LOG.md` trên Android thật; nếu mượn được iPhone thật thì test Safari tab và PWA Home Screen, nếu không giữ trạng thái `NEEDS REAL IPHONE VERIFICATION`; chụp bổ sung ảnh Cloudflare Free/UI/Admin; quay video demo dự phòng.

### P1 - Nên có nếu còn thời gian

7. **Bổ sung chỉ số “edit rate / no-edit completion”** từ `ai_logs.edited_fields` nếu có đủ mẫu, kèm cỡ mẫu rõ ràng; đây là bằng chứng thực tế cho tuyên bố “bản nháp AI hữu ích, người dùng ít phải sửa”.
8. **Chuẩn bị một câu diễn giải kết quả ablation:** “Nếu chỉ gọi LLM tự do thì yếu; thêm schema thì tăng; thêm luật tất định và mapping thì mới đạt tiền 44/44 trên Dev-50 sơ bộ.” Kèm biểu đồ/bảng từ `data/eval_results/`.
9. **Thêm mục ngắn “Đối chiếu với sản phẩm thương mại”** vào Chương 1 hoặc Chương 5 ở mức định tính, nêu rõ không phải benchmark trực tiếp; trích dẫn nguồn công khai có ngày truy cập.
10. **Tập kịch bản sự cố 15 giây:** mất mạng (nháp IndexedDB, gửi lại thủ công giữ `request_id`), hết quota (`503` → nhập chữ), từ chối quyền micro (hướng dẫn + nhập chữ), file quá lớn/sai MIME (`413`/`400`).

### P2 - Không bắt buộc, cân nhắc lợi ích/chi phí

11. **Không mua Premium MISA để test đối đầu.** Nếu có sẵn tài khoản, chỉ ghi nhận quan sát định tính, không đưa vào báo cáo như benchmark và không dùng để kết luận hơn/kém.
12. **Không thêm tính năng sản phẩm mới.** Sau Gate 4 chỉ sửa lỗi và ổn định demo.

---

## 8. Đề xuất BỎ / CẮT / KHÔNG LÀM

### 8.1. Bỏ khỏi lời nói và slide

- “Tính năng ghi âm tạo giao dịch là điểm mới/độc nhất/đầu tiên.” → Sai với thị trường.
- “Dự án thay thế được MISA/MoneyLover.” → Không có bằng chứng, không nằm trong mục tiêu.
- “MISA không làm được X”, “MISA không có bước xác nhận”, “MISA không kiểm soát schema”. → Chỉ được nói: “Không tìm thấy tài liệu công bố công khai tại ngày truy cập.”
- “Chính xác 100%”, “AI thông minh hơn”, “chạy hoàn hảo”. → Kết quả Dev-50 tiền 44/44 chỉ là sơ bộ trên 44 câu văn bản.
- “Hỗ trợ hoàn toàn trên iOS”, “đa nền tảng đã xác minh”. → iPhone thật chưa test (`D-03`).
- “0 VNĐ vĩnh viễn”, “miễn phí mãi mãi”. → Nói “0 VNĐ/tháng theo gói miễn phí hiện hành, không gắn thẻ; phụ thuộc chính sách nhà cung cấp”.

### 8.2. Cắt khỏi phạm vi triển khai (giữ ở Hướng phát triển)

- OCR hóa đơn.
- Liên kết ngân hàng/đọc thông báo giao dịch.
- Tách nhiều giao dịch trong một câu (hiện chỉ từ chối an toàn và hướng dẫn tách câu).
- Dự báo chi tiêu, phát hiện giao dịch bất thường.
- Fine-tune mô hình, ghi âm nền, app native.
- Mọi tính năng giao diện mới không phục vụ trực tiếp việc lấy bằng chứng.

### 8.3. Điều chỉnh câu chữ trong tài liệu

- Trong Chương 1, Bảng 1.1 đang ghi “Hộp đen, không công bố chi tiết thuật toán” cho MISA/MoneyLover. Nên đổi thành **“Không tìm thấy công bố công khai chi tiết thuật toán tại ngày truy cập”** để tránh khẳng định quá mức.
- Các bảng kết quả Dev-50 phải luôn kèm nhãn **“kết quả sơ bộ trên ngân hàng câu văn bản tập Dev, không thay thế kết quả Test Gate 5”**.
- Khi nhắc MISA/MoneyLover trong báo cáo, nên trích dẫn nguồn công khai có ngày truy cập (xem §10).

---

## 9. Checklist trước buổi bảo vệ

- [ ] Cập nhật trạng thái `G1–G5` trong `DECISION_REGISTER.md` theo kết quả thực tế.
- [ ] Thu và gán nhãn đủ clip theo thiết kế (hoặc ghi rõ phương án giảm mẫu có giải trình).
- [ ] Chạy đánh giá Test một lần với `--confirm-gate5-freeze`; điền Bảng 5.2–5.5.
- [ ] Hoàn tất khảo sát AB/BA 5–10 người hoặc ghi rõ chưa thực hiện.
- [ ] Rà slide 3 theo §5.2, có footnote nguồn và câu chốt.
- [ ] Thêm “Bản đồ bằng chứng” vào phụ lục bảo vệ.
- [ ] Dry-run demo trên Android thật: `extract`, `clarify`, `reject`, xác nhận lưu, chống trùng, admin `ai_logs`.
- [ ] Quay video demo dự phòng; kiểm tra URL live và mã QR.
- [ ] Điền `DEVICE_TEST_LOG.md`; giữ nhãn `NEEDS REAL IPHONE VERIFICATION` nếu chưa mượn được iPhone.
- [ ] Tập trả lời 10 câu trong §6.3, đặc biệt câu 1–4.
- [ ] Rà soát toàn bộ từ ngữ cấm trong §8.1 (slide, báo cáo, kịch bản nói).

---

## 10. Nguồn tham khảo và mức xác minh

| Mã | Nguồn | Nội dung sử dụng | Ngày truy cập | Mức xác minh |
|---|---|---|---|---|
| S1 | MISA JSC, “Hướng Dẫn Sử Dụng Tính Năng ‘Ghi Chép Thu Chi Bằng Giọng Nói’ trên Sổ Thu Chi MISA”, đăng 15/10/2024, https://sothuchi.misa.vn/huong-dan-su-dung-tinh-nang-ghi-chep-thu-chi-bang-giong-noi-tren-so-thu-chi-misa | Tính năng ghi chép bằng giọng nói; chỉ dành cho Premium; có thể ghi thêm nhiều khoản, chỉnh sửa bản ghi, lưu/xóa tất cả; chỉ hỗ trợ khoản thu/chi | 27/12/2026 | VERIFIED (trang chính thức MISA) |
| S2 | MISA JSC, “Nâng cấp tài khoản - Sổ Thu Chi MISA Premium”, https://sothuchi.misa.vn/nang-cap-tai-khoan | Giá 49.000đ/tháng, 215.000đ/năm, 799.000đ trọn đời; quyền lợi Premium | 27/12/2026 | VERIFIED (giá có thể thay đổi) |
| S3 | MoneyLover, trang ứng dụng Google Play/App Store (trích mô tả chính thức), https://play.google.com/store/apps/details?id=com.bookmark.money | Thêm giao dịch bằng tay, giọng nói hoặc chụp hóa đơn | 27/12/2026 | VERIFIED (mô tả ứng dụng) |
| S4 | MoneyLover Support, “Add transactions faster and easier with AI feature”, cập nhật 30/09/2026, https://moneylover.zendesk.com/hc/en-us/articles/42320025248409-Add-transactions-faster-and-easier-with-AI-feature | MoneyLover Assistant nhận diện số tiền, danh mục, ghi chú từ nhập liệu tự do | 27/12/2026 | VERIFIED (trung tâm hỗ trợ chính thức) |
| S5 | MoneyLover Support, “How to create transactions with Siri AI”, cập nhật 30/09/2026, https://moneylover.zendesk.com/hc/en-us/articles/62386526509209-How-to-create-transactions-with-Siri-AI | Tạo giao dịch bằng Siri AI | 27/12/2026 | VERIFIED (trung tâm hỗ trợ chính thức) |
| S6 | Rolly, “Rolly vs Money Lover: So Sánh Thẳng Thắn Cho Người Dùng Việt 2026”, 13/04/2026, https://rollyapp.ai/vi/blog/rolly-vs-money-lover-2026 | Rolly tự quảng bá hiểu tiếng lóng tiền Việt | 27/12/2026 | NOT INDEPENDENTLY VERIFIED (blog tiếp thị của đối thủ) |

**Nguồn nội bộ trong repo:**

- `DECISION_REGISTER.md`: `INV-01..11`, `D-03`, `D-04`, `D-11`, `D-12`, `D-14`, `P-01/02/06`, `G1–G5`.
- `docs/thesis/chuong_1_mo_dau.md` (Bảng 1.1), `chuong_4_trien_khai_kiem_thu.md` (Bảng 4.3–4.6), `chuong_5_khung_thuc_nghiem.md` (Bảng 5.1 và khung 5.2–5.5), `chuong_6_ket_luan.md`.
- `data/sentence_bank_dev.csv`, `data/sentence_bank_test.csv`, `data/edge_cases_50.csv`, `data/oos_cases_20.csv`.
- `data/eval_results/dev_b0_full50.json` … `dev_b3_full50.json`, `oos_b0_full20.json`, `oos_b3_full20.json`, `edge_b0_full50.json`.
- `TEST_PLAN.md`, `docs/USER_STUDY_PROTOCOL.md`, `docs/DEVICE_TEST_LOG.md`, `docs/CONSENT_FORM.md`.
- Mã nguồn: `src/lib/rules/`, `src/lib/ai/`, `config/lexicon_v1.json`, `supabase/migrations/`.

> **Lưu ý cập nhật:** Giá và tính năng của MISA/MoneyLover có thể thay đổi. Trước buổi bảo vệ nên mở lại các URL trong bảng trên, chụp màn hình hoặc lưu bản in nếu cần; cập nhật ngày truy cập mới.
