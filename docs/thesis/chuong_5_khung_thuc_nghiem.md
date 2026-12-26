# Chương 5. Thiết kế thực nghiệm và kết quả đánh giá

## 5.1. Thiết kế bộ dữ liệu và quy trình gán nhãn

Bộ dữ liệu đánh giá của đề tài gồm ba tập độc lập (quy mô chốt tại D-11):

1. Tập giọng nói chính gồm 100 clip (mỗi clip 3 đến 7 giây, thu từ 10 tình nguyện viên, mỗi người 10 câu gồm 4 câu rõ ràng, 3 câu tự nhiên và 3 câu khó). Dữ liệu chia tách theo người nói (speaker-disjoint): 5 người đầu tiên (50 clip) thuộc tập phát triển (Dev, dùng để tinh chỉnh quy tắc và prompt), 5 người còn lại (50 clip) thuộc tập kiểm thử (Test, giữ kín và chạy đúng một lần tại Gate 5).
2. Tập văn bản biên gồm 50 câu (data/edge_cases_50.csv) tập trung vào số tiền bằng chữ khó, từ lóng trùng đơn vị đo lường, ngày tương đối/mơ hồ/tương lai và xung đột ánh xạ danh mục. Tập này luôn được báo cáo riêng.
3. Tập ngoài phạm vi gồm 20 câu (data/oos_cases_20.csv) chứa nhiều giao dịch trong một câu hoặc câu không phải giao dịch, dùng để kiểm thử khả năng từ chối an toàn.

Nhãn vàng được xây dựng theo hướng dẫn khóa trước (docs/ANNOTATION_GUIDELINES.md). Bản gỡ băng chuẩn (gold_transcript) không quy đổi số tiền sang chữ số trước khi chấm WER và CER. Độ tin cậy nhãn được kiểm tra chéo 20 đến 30% mẫu nếu có người gán thứ hai, hoặc gán lại 30% mẫu phân tầng sau tối thiểu 7 ngày (intra-annotator agreement) nếu chỉ có một người gán.

## 5.2. Kết quả thử nghiệm sơ bộ trên tập phát triển (Dev, n = 50)

Lưu ý phương pháp: Các số liệu trong mục này được đo trên ngân hàng câu văn bản của tập phát triển (data/sentence_bank_dev.csv, n = 50, gồm 44 câu extract và 6 câu clarify) nhằm kiểm tra công cụ đánh giá và phân tích lỗi trước khi đóng băng hệ thống. Kết quả này tuyệt đối không thay thế số liệu kiểm thử chính thức trên tập Test 50 clip giữ kín tại Gate 5.

| Cấu hình (trên Dev văn bản, n = 50) | (a) Đúng hoàn toàn | (b) Làm rõ/từ chối đúng | (c) Sai | (d) Lỗi kỹ thuật | Tiền Exact-match | Danh mục Exact-match | Type Macro-F1 | Danh mục Macro-F1 | Latency p50 / p95 |
|---|---|---|---|---|---|---|---|---|---|
| B0 (Regex và từ khóa thuần, 0 LLM) | 0/50 (0,0%) | 6/50 (12,0%) | 44/50 (88,0%) | 0/50 (0,0%) | 0/44 (0,0%) | 28/44 (63,6%) | 89,7% | 69,7% | N/A |
| B3 (Llama 3.3 70B + JSON Schema + few-shot + kiểm tra lóng) | 38/50 (76,0%) | 5/50 (10,0%) | 7/50 (14,0%) | 0/50 (0,0%) | 42/44 (95,5%) | 40/44 (90,9%) | 100,0% | 87,9% | 2.552 ms / 5.203 ms |

Phân tích 7 trường hợp sai của cấu hình B3 trong script đánh giá (tệp data/eval_results/dev_b3_full50.json) cho thấy giá trị thực tế của tầng quy tắc xác định trong hệ thống ứng dụng:

- DEV-026 ("một trăm mốt"): LLM tự tính nhầm thành 121.000 thay vì 110.000. Trong pipeline thực tế (applyDeterministicRules), bộ chuẩn hóa xác định money-normalizer.ts quy đổi đúng cụm "một trăm mốt" thành 110.000 và ghi đè số học của LLM.
- DEV-028 (hoàn tiền), DEV-029 (cắt tóc), DEV-030 (sữa tươi) và DEV-043 (tập bơi): LLM chọn lệch danh mục so với nhãn vàng, nhưng cả bốn từ khóa này đều đã nằm trong bảng ánh xạ mặc định 0002_seed_defaults.sql của hệ thống.
- DEV-038 ("một chai rưỡi lận"): LLM hỏi lại quá thận trọng (false-clarification, 1/44 mẫu), trong khi bộ chuẩn hóa xác định đã xử lý đúng biểu thức này thành 1.500.000.
- DEV-045 ("Sáng nay tôi ghé quán quen ăn bún bò với bạn thân"): LLM trả về reject thay vì clarify với lý do thiếu số tiền. Đây là trường hợp cần theo dõi khi rà soát prompt trước mốc đóng băng Gate 5.

Ngoài ra, trên mẫu thử 10 câu ngoài phạm vi (OOS-001 đến OOS-010, tệp data/eval_results/oos_b0_sample10.json và oos_b3_sample10.json), cấu hình B0 chỉ từ chối đúng 5/10 câu (50,0%), trong khi B3 từ chối đúng 10/10 câu (100,0%, p50 = 1.942 ms, p95 = 3.745 ms).

## 5.3. Khung bảng báo cáo chính thức tại Gate 5 (tập Test giữ kín)

Tập kiểm thử 50 clip (data/sentence_bank_test.csv) hiện được khóa cứng trong scripts/eval-extraction.mjs và scripts/eval-stt-audio.mjs (từ chối chạy nếu thiếu cờ --confirm-gate5-freeze). Các bảng dưới đây sẽ được điền đúng một lần sau khi hoàn tất thu thập 100 clip và đóng băng cấu hình tại Gate 5.

### Bảng 5.1. Kết quả tầng nhận dạng giọng nói (RQ1, 50 clip Test)

| Nhóm độ khó | Số clip | WER âm tiết (%) | CER (%) | Amount Exact-match sau chuẩn hóa (%) | Latency p50 / p95 (ms) |
|---|---|---|---|---|---|
| Rõ ràng (clear) | 20 | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] |
| Tự nhiên (natural) | 15 | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] |
| Khó (hard) | 15 | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] |
| Toàn tập Test | 50 | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] | [CHỜ SỐ LIỆU GATE 5] |

### Bảng 5.2. Kết quả Ablation tầng trích xuất (RQ2, 50 gold_transcript tập Test)

| Điều kiện | (a) Đúng | (b) Làm rõ/từ chối đúng | (c) Sai | (d) Lỗi kỹ thuật | Tiền (%) | Ngày (%) | Loại Macro-F1 | Danh mục Macro-F1 | Safe-clarification |
|---|---|---|---|---|---|---|---|---|---|
| B0 (Regex, không LLM) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] |
| B1 (LLM tự do) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] |
| B2 (LLM + Schema + Zod) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] |
| B3 (Pipeline đầy đủ) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] |

### Bảng 5.3. Kết quả tách riêng tập câu biên (50 câu) và OOS (20 câu)

| Tập dữ liệu | (a) Đúng | (b) Làm rõ/từ chối đúng | (c) Sai | (d) Lỗi kỹ thuật | Ghi chú |
|---|---|---|---|---|---|
| Tập biên (edge_cases_50.csv) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | Báo cáo tách biệt |
| Tập OOS (oos_cases_20.csv) | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | [CHỜ GATE 5] | Báo cáo tách biệt |

### Bảng 5.4. Kết quả đầu-cuối (50 clip Test) và khảo sát người dùng mô tả AB/BA (RQ3)

Khảo sát mô tả RQ3 (5 đến 10 tình nguyện viên, thứ tự AB/BA cân bằng trên bộ 5 giao dịch T1 đến T5) sẽ được tổng hợp từ dữ liệu xuất bởi trang /app/study thông qua lệnh npm run eval:study:

| Phương thức | Số lượt (N x 5) | Thời gian (s), Median (IQR) | Thời gian (s), Mean ± SD | Thao tác, Median (IQR) | Độ chính xác trường (%) | Số lỗi kỹ thuật |
|---|---|---|---|---|---|---|
| Nhập tay (Manual) | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] |
| Giọng nói AI (Voice AI) | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] | [CHỜ RQ3] |
