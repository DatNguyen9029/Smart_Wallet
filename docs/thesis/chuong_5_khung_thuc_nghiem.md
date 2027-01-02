# Chương 5. Thiết kế thực nghiệm và kết quả đánh giá

## 5.1. Thiết kế bộ dữ liệu, chống rò rỉ và quy trình gán nhãn vàng

Quy trình thực nghiệm được thiết kế nhằm bảo đảm tính tách biệt nghiêm ngặt giữa dữ liệu tinh chỉnh (tập phát triển) và dữ liệu đo lường chính thức (tập kiểm thử), như mô tả trong Hình 5.1. Tổng thể bộ dữ liệu (`D-11`) bao gồm ba tập độc lập:

1. **Tập giọng nói chính (100 clip):** Thu từ 10 tình nguyện viên, mỗi người ghi 10 câu (độ dài 3 đến 7 giây) gồm 4 câu rõ ràng, 3 câu tự nhiên và 3 câu khó (nói nhanh, khẩu ngữ/từ lóng, ồn nhẹ). Dữ liệu được chia tách người nói hoàn toàn (speaker-disjoint): 5 người đầu tiên (`50` clip) thuộc tập Dev, 5 người còn lại (`50` clip) thuộc tập Test giữ kín. Ngân hàng câu của hai tập được xây dựng riêng biệt và kiểm tra trùng lặp bằng 4-gram/Jaccard.
2. **Tập văn bản biên (`data/edge_cases_50.csv`, `n = 50`):** Gồm các biểu thức số tiền nói bằng chữ khó, từ lóng trùng đơn vị đo lường vật lý, ngày mơ hồ/tương lai và xung đột ánh xạ danh mục. Tập này luôn được báo cáo tách biệt.
3. **Tập ngoài phạm vi (`data/oos_cases_20.csv`, `n = 20`):** Gồm các câu chứa nhiều giao dịch trong một câu hoặc câu không phải giao dịch tài chính, dùng để kiểm chứng hành vi từ chối an toàn (`expected_action = 'reject'`).

```mermaid
flowchart TD
    POOL["Ngân hàng dữ liệu đánh giá (D-11)"]
    POOL --> DEV["Tập Dev (5 người / 50 clip)\nTinh chỉnh prompt, lexicon, mapping"]
    POOL --> TEST["Tập Test giữ kín (5 người / 50 clip)\nSpeaker-disjoint, khóa cứng INV-10"]
    POOL --> EDGE["Tập biên (50 câu văn bản)\nBáo cáo riêng"]
    POOL --> OOS["Tập ngoài phạm vi (20 câu OOS)\nBáo cáo riêng"]

    DEV --> FREEZE["Đóng băng tại Gate 5\n(Commit SHA, model, prompt, schema, lexicon)"]
    TEST --> FREEZE
    FREEZE --> RQ1["RQ1: Tầng STT\nWER âm tiết, CER, Amount EM"]
    FREEZE --> RQ2["RQ2: Tầng Trích xuất & Ablation\nB0 -> B1 -> B2 -> B3 (Macro-F1, Exact-match)"]
    FREEZE --> E2E["Đầu-cuối 50 clip\n4 nhóm (a)(b)(c)(d), latency p50/p95"]
    EDGE --> REP["Bảng kết quả bổ sung tách biệt"]
    OOS --> REP
    RQ3["Khảo sát người dùng AB/BA\n(5-10 người, /app/study)"] --> DESC["Thống kê mô tả Median (IQR), Mean (SD)"]
```

Nhãn vàng được tạo thủ công theo tài liệu hướng dẫn đã khóa trước (`docs/ANNOTATION_GUIDELINES.md`), bao gồm `gold_transcript`, `transaction_type`, `amount_vnd`, `category`, `transaction_date`, `date_status` (`exact` hoặc `unknown`), `note` và `expected_action` (`extract`, `clarify` hoặc `reject`). Độ tin cậy nhãn được kiểm tra chéo 20 đến 30% mẫu nếu có người gán thứ hai, hoặc gán lại 30% mẫu phân tầng sau tối thiểu 7 ngày (intra-annotator agreement) nếu chỉ có một người gán. Hiện tại, cả `scripts/eval-extraction.mjs` và `scripts/eval-stt-audio.mjs` đều khóa cứng tập `test` và từ chối thực thi nếu thiếu cờ `--confirm-gate5-freeze` (`INV-10`).

## 5.2. Hệ thống chỉ số đo lường và thiết kế thí nghiệm Ablation

Các chỉ số đo lường được định nghĩa thống nhất cho từng tầng đánh giá:

- **Tầng STT (RQ1):** Tỷ lệ lỗi từ theo âm tiết tiếng Việt (`WER`) và tỷ lệ lỗi ký tự (`CER`) được tính sau khi chuẩn hóa chữ thường, loại bỏ dấu câu và gộp khoảng trắng, nhưng tuyệt đối không quy đổi biểu thức số tiền sang chữ số trước khi chấm [5]:

$$\mathrm{WER} = \frac{S + D + I}{N}$$

trong đó $S$, $D$, $I$ lần lượt là số phép thay thế, xóa và chèn âm tiết, còn $N$ là tổng số âm tiết của `gold_transcript`. Riêng độ chính xác trường số tiền (`Amount Exact-match`) được tính sau khi chuẩn hóa giá trị về số nguyên VND.

- **Tầng trích xuất (RQ2):** Đánh giá `Exact-match Accuracy` cho số tiền và ngày tháng (gồm cả nhãn `unknown`); đánh giá `Precision`, `Recall`, `Macro-F1` và ma trận nhầm lẫn cho loại giao dịch và danh mục [9]:

$$\mathrm{Macro\text{-}F1} = \frac{1}{|C|} \sum_{c \in C} \frac{2 \cdot P_c \cdot R_c}{P_c + R_c}$$

Hành vi hỏi làm rõ được đo riêng qua `safe-clarification rate` (tỷ lệ hỏi lại đúng trên các câu `clarify`), `false-extraction` (lỡ trích xuất trên câu cần làm rõ) và `false-clarification` (hỏi lại không cần thiết trên câu đủ thông tin).

- **Đầu-cuối bốn nhóm độc lập và thí nghiệm Ablation:** Mọi lần chạy được xếp vào đúng một trong bốn nhóm không chồng lấn: `(a)` trích xuất đúng hoàn toàn (gồm loại, số tiền, danh mục và ngày), `(b)` làm rõ hoặc từ chối đúng, `(c)` trích xuất sai (hoặc nhầm hành động), `(d)` lỗi kỹ thuật (sai lược đồ sau retry, lỗi API hoặc timeout). Không gộp `(b)` vào lỗi và không loại mẫu `(d)` khỏi báo cáo. Bốn cấu hình ablation gồm: `B0` (regex và từ khóa thuần, 0 LLM), `B1` (LLM văn bản tự do không lược đồ), `B2` (LLM kèm JSON Schema và chuẩn hóa số học cơ bản, không có chính sách an toàn và không dùng bảng mapping) và `B3` (pipeline đầy đủ có quy tắc an toàn, phương ngữ ba miền, khôi phục âm vị có kiểm chứng và `250` quy tắc ánh xạ mặc định). Không dùng điểm confidence tự khai của LLM để báo cáo hiệu chuẩn xác suất (`INV-10`).

- **Khảo sát người dùng AB/BA (RQ3):** Tổ chức với 5 đến 10 tình nguyện viên thực hiện cùng bộ 5 tình huống (`T1` đến `T5`) bằng cả hai phương thức nhập tay và giọng nói theo thứ tự cân bằng `AB/BA`. Do cỡ mẫu nhỏ, kết quả chỉ sử dụng thống kê mô tả gồm trung vị kèm khoảng tứ phân vị `Median (IQR)` và trung bình kèm độ lệch chuẩn `Mean (SD)`.

## 5.3. Kết quả thử nghiệm sơ bộ trên tập phát triển (Dev-50), OOS-20 và Edge-50

Để kiểm chứng bộ công cụ đánh giá đã đồng bộ 1-1 với mã nguồn sản phẩm (`12` danh mục whitelist, `250` quy tắc ánh xạ đọc trực tiếp từ `0002_seed_defaults.sql` và `0006_expand_fuel_regional_mappings.sql`, bộ chuẩn hóa tiền từ `config/lexicon_v1.json`, bộ chuẩn hóa ngày và thứ trong tuần tại mốc tham chiếu `2026-12-26T05:00:00Z`), nhóm đã chạy đo trọn bộ bốn cấu hình ablation (`B0`, `B1`, `B2`, `B3`) trên tập phát triển (`data/sentence_bank_dev.csv`, `n = 50`: gồm 44 câu `extract` và 6 câu `clarify`), đối chiếu `B0` và `B3` trên toàn bộ tập ngoài phạm vi (`data/oos_cases_20.csv`, `n = 20`) cũng như toàn bộ tập văn bản biên (`data/edge_cases_50.csv`, `n = 50`: gồm 38 câu `extract` và 12 câu `clarify`). Lưu ý quan trọng: đây là kết quả trên ngân hàng câu văn bản của tập phát triển và các tập bổ trợ, tuyệt đối không thay thế kết quả chính thức trên tập Test 50 clip giữ kín tại Gate 5.

Bảng 5.1 tổng hợp các chỉ số trích xuất từ các tệp JSON thực tế trong `data/eval_results/` (`dev_b0_full50.json`, `dev_b1_full50.json`, `dev_b2_full50.json`, `dev_b3_full50.json`, `oos_b0_full20.json`, `oos_b3_full20.json`, `edge_b0_full50.json`, `edge_b3_full50.json`).

| Tập dữ liệu & Cấu hình | `n` | `(a)` Đúng đủ (gồm ngày) | `(b)` Làm rõ / Từ chối đúng | `(c)` Sai | `(d)` Lỗi kỹ thuật | Tiền Exact-match | Ngày Exact-match | Danh mục Exact-match | Loại Macro-F1 | Danh mục Macro-F1 | Latency `p50 / p95` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Dev `B0` (Regex thuần) | 50 | 0/50 (0,0%) | 6/50 (12,0%) | 44/50 (88,0%) | 0/50 (0,0%) | 0/44 (0,0%) | 44/44 (100,0%) | 28/44 (63,6%) | 89,7% | 69,7% | N/A |
| Dev `B1` (LLM tự do) | 50 | 1/50 (2,0%) | 0/50 (0,0%) | 47/50 (94,0%) | 2/50 (4,0%) | 38/43 (88,4%) | 4/43 (9,3%) | 11/43 (25,6%) | 100,0% | 19,7% | 1.363 / 3.094 ms |
| Dev `B2` (LLM + Schema) | 50 | 24/50 (48,0%) | 0/50 (0,0%) | 26/50 (52,0%) | 0/50 (0,0%) | 34/44 (77,3%) | 38/44 (86,4%) | 30/44 (68,2%) | 84,3% | 65,3% | 3.173 / 5.685 ms |
| Dev `B3` (Pipeline đầy đủ) | 50 | 44/50 (88,0%) | 6/50 (12,0%) | 0/50 (0,0%) | 0/50 (0,0%) | 44/44 (100,0%) | 44/44 (100,0%) | 44/44 (100,0%) | 100,0% | 100,0% | 2.625 / 3.442 ms |
| OOS `B0` (Regex thuần) | 20 | 0/20 (0,0%) | 5/20 (25,0%) | 15/20 (75,0%) | 0/20 (0,0%) | N/A | N/A | N/A | N/A | N/A | N/A |
| OOS `B3` (Pipeline đầy đủ) | 20 | 0/20 (0,0%) | 20/20 (100,0%) | 0/20 (0,0%) | 0/20 (0,0%) | N/A | N/A | N/A | N/A | N/A | 2.308 / 2.874 ms |
| Edge `B0` (Regex thuần) | 50 | 4/50 (8,0%) | 12/50 (24,0%) | 34/50 (68,0%) | 0/50 (0,0%) | 4/38 (10,5%) | 37/38 (97,4%) | 28/38 (73,7%) | 99,2% | 75,1% | N/A |
| Edge `B3` (Pipeline đầy đủ) | 50 | 37/50 (74,0%) | 12/50 (24,0%) | 1/50 (2,0%) | 0/50 (0,0%) | 38/38 (100,0%) | 38/38 (100,0%) | 37/38 (97,4%) | 100,0% | 97,9% | 2.709 / 4.236 ms |

Xu hướng tiến hóa qua bốn bậc cấu hình thể hiện rõ trên Hình 5.2 (so sánh bốn chỉ số chính trên tập Dev) và Hình 5.3 (phân bố bốn nhóm kết quả trên Dev và tỷ lệ từ chối an toàn trên OOS). Cấu hình `B0` không đọc được số tiền viết bằng chữ (`0/44`, kéo theo `false-clarification = 43` trên Dev và `32` trên Edge) và chỉ từ chối được `5/20` câu nhiều giao dịch trên OOS. Cấu hình `B1` (LLM tự do không lược đồ) phát sinh `2/50` lỗi kỹ thuật `(d)` do sai định dạng JSON, phân loại danh mục ngoài whitelist (`Macro-F1 = 19,7%`), gần như bỏ sót quy đổi ngày (`4/43`, `9,3%`) và trích xuất nhầm toàn bộ câu cần hỏi lại (`0/5`, `false-extraction = 5`). Khi bổ sung JSON Schema ở `B2`, lỗi kỹ thuật `(d)` giảm về `0/50` và tỷ lệ đúng đủ `(a)` tăng từ `2,0%` lên `48,0%`, nhưng do thiếu chính sách an toàn và thiếu bảng ánh xạ nên `B2` vẫn ép trích xuất toàn bộ `6/6` câu thiếu thông tin hoặc mơ hồ (`false-extraction = 6`). Cuối cùng, cấu hình đề xuất `B3` sau khi đồng bộ bộ quy tắc phương ngữ và tối ưu độ trễ đạt bước nhảy rõ nét trên cả ba tập: trên `Dev-50`, nhóm `(a)` đạt `44/50 (88,0%)` và nhóm `(b)` đạt `6/50 (12,0%)` (tổng hành vi đúng `50/50`, `0` lỗi `(c)` và `(d)`, độ trễ `p95` giảm từ `7.270 ms` xuống `3.442 ms`); trên `OOS-20`, tỷ lệ từ chối an toàn đạt `20/20 (100,0%)` với `p95 = 2.874 ms`; và trên tập biên khó `Edge-50`, nhóm `(a)` đạt `37/50 (74,0%)` cùng nhóm `(b)` đạt `12/50 (24,0%)` (tổng hành vi đúng `49/50`, tương đương `98,0%`, với `38/38` tiền Exact-match, `38/38` ngày Exact-match, `12/12` hỏi làm rõ an toàn, `0` trường hợp `false-extraction` và `p95 = 4.236 ms`).

Đối chiếu quá trình tinh chỉnh trên tập phát triển và phân tích trường hợp biên còn lại trên `edge_b3_full50.json` làm rõ giá trị của kiến trúc kiểm soát tất định trước mốc đóng băng Gate 5:

1. **Khắc phục bốn biên lỗi từng xuất hiện ở vòng đo `Dev-50` đầu tiên:** Cụm hành động vừa diễn ra đi kèm kỳ cước tháng hiện tại (`DEV-023`, `"Mới đóng tiền mạng wifi tháng mười hai..."`) được giải về hôm nay (`exact`); thuật toán bao hàm cụm từ ghép dài hơn xử lý dứt điểm `"nồi cơm điện"` ưu tiên hơn `"cơm"` (`DEV-035`) và `"xăng đan"` ưu tiên hơn `"xăng"`; từ lóng tiền tệ không kèm danh từ vật lý mơ hồ (`DEV-038`, `"một chai rưỡi lận"`) được nâng về `extract`; và các câu giao dịch đơn thiếu giá tiền (`DEV-045`, `"Đổ xăng"`, `"Ăn phở"`) được chuyển an toàn sang `clarify` (`MISSING_AMOUNT`) thay vì bị từ chối cụt.
2. **Trường hợp biên duy nhất thuộc nhóm `(c)` trên `Edge-50` (`EDGE-042`):** Với câu `"Mua sách và uống cà phê tại quán cà phê sách hết một trăm hai mươi ngàn"`, hệ thống trích xuất chính xác loại (`expense`), số tiền (`120.000`) và ngày (`2026-12-26 exact`), nhưng chọn danh mục mặc định `Ăn uống` thay vì nhãn vàng `Học tập` do câu đồng thời chứa hai hoạt động tiêu dùng ngang trọng số (`"sách"` và `"cà phê"`). Trong giao diện thực tế, bộ phân loại đã bật cờ `mappingConflict = true` (`D-10`) và hiển thị cả hai chip `Học tập (sách)` cùng `Ăn uống (cà phê)` để người dùng chạm chọn trong một thao tác trước khi xác nhận lưu.

## 5.4. Khung bảng kết quả chính thức tại Gate 5 (Tập Test giữ kín và RQ3)

Các bảng từ Bảng 5.2 đến Bảng 5.5 sẽ được điền đúng một lần sau khi hoàn tất thu thập 100 clip, đóng băng cấu hình (commit SHA, mô hình, prompt, schema, lexicon, mapping) và chạy tập kiểm thử `data/sentence_bank_test.csv` bằng cờ `--confirm-gate5-freeze`.

Bảng 5.2 trình bày khung báo cáo tầng nhận dạng tiếng nói (RQ1) trên 50 clip tập Test.

| Nhóm độ khó | Số clip | WER âm tiết (%) | CER (%) | Amount Exact-match (%) | Latency `p50 / p95` (ms) |
|---|---|---|---|---|---|
| Rõ ràng (`clear`) | 20 | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| Tự nhiên (`natural`) | 15 | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| Khó (`hard`) | 15 | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| Toàn tập Test | 50 | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |

Bảng 5.3 trình bày khung thí nghiệm ablation tầng trích xuất (RQ2) trên 50 `gold_transcript` của tập Test.

| Điều kiện | `(a)` Đúng | `(b)` Làm rõ / Từ chối đúng | `(c)` Sai | `(d)` Lỗi kỹ thuật | Tiền (%) | Ngày (%) | Loại Macro-F1 | Danh mục Macro-F1 | Safe-clarification |
|---|---|---|---|---|---|---|---|---|---|
| `B0` (Regex, 0 LLM) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| `B1` (LLM tự do) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| `B2` (LLM + Schema) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |
| `B3` (Pipeline đầy đủ) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` |

Bảng 5.4 tách riêng kết quả bổ sung trên 50 câu văn bản biên và 20 câu ngoài phạm vi tại cùng mốc đóng băng Gate 5.

| Tập dữ liệu bổ sung | `(a)` Đúng | `(b)` Làm rõ / Từ chối đúng | `(c)` Sai | `(d)` Lỗi kỹ thuật | Ghi chú báo cáo |
|---|---|---|---|---|---|
| Tập biên (`edge_cases_50.csv`) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | Không gộp vào 50 mẫu chính |
| Tập OOS (`oos_cases_20.csv`) | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | `[DATA: GATE 5]` | Không gộp vào 50 mẫu chính |

Bảng 5.5 dành cho kết quả đầu-cuối (50 clip Test) và khảo sát người dùng mô tả đối chứng AB/BA (RQ3), tổng hợp tự động bằng lệnh `npm run eval:study`. Quy trình phân nhóm cân bằng `AB/BA`, khảo sát Likert sau thử nghiệm và ghi log cô lập vào schema `research` được mô hình hóa ở Hình 5.4.

| Phương thức (RQ3) | Số lượt (`N x 5`) | Thời gian (s), Median (IQR) | Thời gian (s), Mean (SD) | Thao tác, Median (IQR) | Độ chính xác trường (%) | Số lỗi kỹ thuật | Điểm Likert TB (1 đến 5) |
|---|---|---|---|---|---|---|---|
| Nhập tay (`manual`) | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` |
| Giọng nói AI (`voice`) | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` | `[DATA: RQ3]` |

## 5.5. Thảo luận kết quả (khung 7 bước học thuật)

*(Các đoạn dưới đây thiết lập đầy đủ mạch lập luận theo cấu trúc bảy bước; sau khi có số liệu Gate 5 và RQ3, các nhận định sơ bộ sẽ được đối chiếu và hoàn thiện bằng kết quả trên tập Test giữ kín.)*

1. **Trả lời câu hỏi nghiên cứu:** Bằng chứng thử nghiệm sơ bộ trên tập phát triển và kiểm thử trực tiếp trên Production cho thấy kiến trúc lai `B3` xử lý tin cậy số tiền viết bằng chữ, từ lóng và câu ngoài phạm vi (`100%` độ chính xác tiền trên Dev-50 và `20/20` từ chối đúng trên OOS-20). Kết luận định lượng chính thức cho `RQ1`, `RQ2` và `RQ3` sẽ được chốt sau khi chạy đúng một lần tập Test 50 clip và khảo sát AB/BA tại Gate 5 (`[DATA: GATE 5]`).
2. **Lý giải cơ chế:** Sự vượt trội của `B3` so với `B0` và so với bản LLM chưa đồng bộ quy tắc đến từ sự phân vai rõ ràng. LLM giải quyết tính linh hoạt ngữ nghĩa của câu nói tự nhiên và tách câu nhiều giao dịch, trong khi tầng quy tắc TypeScript tất định khắc phục lỗi số học đặc thù tiếng Việt (chẳng hạn lỗi LLM tự tính `"một trăm mốt"` thành `121.000` được `money-normalizer.ts` ghi đè thành `110.000`), giải chính xác thứ trong tuần phía máy chủ và ngăn chặn đoán mò đơn vị vật lý. Một giải pháp thay thế là chỉ mở rộng prompt LLM dài hơn, song cách đó tốn thêm token, tăng độ trễ và vẫn không bảo đảm tính tất định.
3. **Đối chiếu với tài liệu liên quan:** Kết quả tiền xử lý âm thanh và từ điển miền chi tiêu tương đồng với nhận định của các nghiên cứu ASR tiếng Việt cho hội thoại tài chính rằng nhiễu ngữ cảnh và thuật ngữ chuyên miền cần giải pháp bổ trợ bên ngoài mô hình đa ngôn ngữ tổng quát [3], [4]. Ngoài ra, cơ chế tách ba nhánh `extract`, `clarify`, `reject` cùng bước xác nhận bắt buộc hiện thực trực tiếp nguyên lý mixed-initiative của Horvitz nhằm giữ quyền quyết định ở người dùng khi độ chắc chắn thấp [7].
4. **Hàm ý thực tiễn:** Thiết kế này chứng minh rằng sinh viên và nhóm phát triển nhỏ có thể xây dựng ứng dụng PWA tích hợp AI có kiểm soát, minh bạch nguồn gốc dữ liệu và đạt chi phí vận hành 0 VNĐ/tháng bằng cách kết hợp hạ tầng miễn phí có ZDR [28], cô lập RLS [10] và thiết kế đồng thuận điện tử tách biệt theo bối cảnh pháp lý hiện hành [12], [13].
5. **Hạn chế cụ thể:** Cần ghi nhận trung thực năm giới hạn ảnh hưởng đến phạm vi suy rộng gồm: (i) chưa kiểm chứng trên thiết bị iPhone thật (`D-03`); (ii) cỡ mẫu mục tiêu 100 clip (5 người nói ở tập Test) và 5 đến 10 người dùng thử chỉ phù hợp thống kê mô tả; (iii) hai lượt suy luận nối tiếp STT và LLM trên đám mây miễn phí vẫn phụ thuộc tải mạng bên ngoài (dù đã tối ưu tầng LLM `p50` xuống `2,3` đến `2,7` giây và tổng luồng giọng nói mục tiêu dưới `5` giây); (iv) chưa hỗ trợ tách nhiều giao dịch trong một câu nói; và (v) phụ thuộc hạn mức cùng điều khoản dịch vụ miễn phí của bên thứ ba [45].
6. **Hướng nghiên cứu tiếp theo bắt nguồn từ hạn chế:** Mở rộng kiểm thử đa thiết bị iOS thật theo quy trình Safari tab và Home Screen PWA; nâng quy mô bộ dữ liệu theo vùng miền kèm nhiều người gán nhãn độc lập để đo hệ số Cohen's Kappa; thử nghiệm chiến lược ghép luồng phát hiện câu nhiều giao dịch để tạo danh sách bản nháp hàng loạt thay vì từ chối; và nghiên cứu thêm mô hình suy luận chạy cục bộ nhằm giảm độ trễ phụ thuộc đám mây.
7. **Thông điệp cốt lõi:** Với các bài toán ghi chép tài chính cá nhân nhạy cảm về số liệu, giá trị của trí tuệ nhân tạo nằm ở khả năng tạo bản nháp an toàn và biết hỏi lại đúng lúc, chứ không phải tự động lưu thay cho con người.
