# COLLECTION_RUNBOOK.md — Hướng dẫn Thu thập 100 Clip & Khảo sát AB/BA (Giai đoạn 3)

> **Đồng bộ với:** `DECISION_REGISTER.md` (`D-11`, `D-15`, `S-02..S-04`), `TEST_PLAN.md` §5, `docs/ANNOTATION_GUIDELINES.md`, `docs/USER_STUDY_PROTOCOL.md`.  
> **Trạng thái Production (31/12/2026):** `https://smart-wallet-td.vercel.app/api/research/status` đang trả `enabled: true`.

---

## 1. Mục tiêu thu thập

| Hạng mục | Link gửi tình nguyện viên | Quy mô mục tiêu | Thời gian / người |
|---|---|---|---|
| **Thu âm giọng nói (Gate 2–3)** | `https://smart-wallet-td.vercel.app/research` | **10 người × 10 clip = 100 clip** (`5 người / 50 clip dev`, `5 người / 50 clip test` speaker-disjoint; mỗi người: 4 rõ, 3 tự nhiên, 3 khó) | ~3 phút |
| **Khảo sát AB/BA (RQ3)** | `https://smart-wallet-td.vercel.app/app/study` | **5–10 tình nguyện viên** (mã `U-01` đến `U-10`, luân phiên nhóm `AB` / `BA`) | ~5 phút |

*(Lưu ý: giữ nguyên thiết bị Android thật hoặc trình duyệt có micro hoạt động; iPhone thật nếu có tình nguyện viên dùng Safari có thể ghi nhận thêm MIME thực tế, không tự tuyên bố đã xác minh iOS nếu chưa có biên bản kiểm thử theo `D-03`.)*

---

## 2. Mẫu tin nhắn mời tình nguyện viên (copy gửi trực tiếp)

### 2.1. Mời thu âm giọng nói (10 người — `/research`)

> Chào bạn, mình đang làm luận văn tốt nghiệp về ứng dụng quản lý chi tiêu bằng giọng nói tiếng Việt (**Ví Thông Minh**). Nhờ bạn hỗ trợ đọc giúp **10 câu mô phỏng ngắn** (~3 phút) nhé:
> - Link: https://smart-wallet-td.vercel.app/research
> - Yêu cầu: đủ **18 tuổi trở lên**, chỉ đọc câu mô phỏng hiển thị sẵn (không nói thông tin cá nhân/tài chính thật), không quay video.
> - Lưu ý: tích đồng thuận A (bắt buộc để xử lý) và nếu bạn đồng ý cho mình lưu audio phục vụ đánh giá luận văn thì tích thêm đồng thuận B. Sau khi xong bạn nhớ lưu **mã rút lui** (`W-XXXX-XXXX`) nếu sau này muốn yêu cầu xóa dữ liệu.
> - Mẹo: chọn chỗ tương đối yên tĩnh, bấm ghi âm và đọc tự nhiên trong khoảng 3–7 giây/câu.
> Cảm ơn bạn nhiều!

### 2.2. Mời khảo sát sử dụng AB/BA (5–10 người — `/app/study`)

> Chào bạn, nhờ bạn giúp mình trải nghiệm thử 2 cách nhập chi tiêu (nhập tay và nói giọng nói) trong **Ví Thông Minh** (~5 phút) cho phần đánh giá người dùng của luận văn:
> - Link: https://smart-wallet-td.vercel.app/app/study *(mình sẽ gửi riêng tài khoản demo và mã `U-XX` + nhóm `AB`/`BA` cho bạn)*
> - Sau khi hoàn thành 5 nhiệm vụ nhỏ, bạn điền giúp 5 câu đánh giá ngắn ngay trên màn hình.
> Cảm ơn bạn đã hỗ trợ!

---

## 3. Lệnh theo dõi, xuất dữ liệu & chạy đánh giá

### 3.1. Xem tiến độ trực tiếp (chỉ đọc, không lộ dữ liệu nhạy cảm)

```powershell
npm run export:research -- --status
```

### 3.2. Xuất tập **Dev** (để tinh chỉnh & gán nhãn Gate 2)

```powershell
npm run export:research -- --split=dev
```

- File audio tải về `data/audio_dev/` (đã thêm vào `.gitignore`, tuyệt đối **không** commit).
- Manifest xuất ra `data/clips_dev.csv` (UTF-8 BOM).
- Điền tay cột `gold_transcript` bằng cách nghe audio thật theo `docs/ANNOTATION_GUIDELINES.md` (không copy output STT làm nhãn vàng).

Chạy đánh giá STT trên tập Dev:

```powershell
npm run eval:stt -- --manifest=data/clips_dev.csv --audio-dir=data/audio_dev --out=data/eval_results/stt_dev.json
```

### 3.3. Xuất tập **Test** (CHỈ mở khi đã vượt Gate 4 & đóng băng cấu hình)

```powershell
npm run export:research -- --split=test --allow-test-export
```

- Audio tải về `data/audio_test/` (đã ignore trong `.gitignore`).
- Sau khi hoàn tất gán nhãn vàng & đo độ tin cậy nhãn (`TEST_PLAN.md §5.2`), chỉ chạy đánh giá tập Test **đúng 1 lần** kèm `--confirm-gate5-freeze`:

```powershell
npm run eval:stt -- --manifest=data/clips_test.csv --audio-dir=data/audio_test --out=data/eval_results/stt_test.json --confirm-gate5-freeze
```

### 3.4. Tổng hợp khảo sát AB/BA (RQ3)

Xuất file `rq3-study-*.csv` từ `/app/study`, lưu vào thư mục `study_exports/` rồi chạy:

```powershell
npm run eval:study -- --dir=./study_exports
```

---

## 4. Lưu ý đóng cổng & bảo vệ quyền riêng tư (`D-15`)

- Ngay khi thu đủ **100 clip hợp lệ** (50 Dev / 50 Test), vào **Vercel Dashboard → Settings → Environment Variables** đổi `RESEARCH_COLLECTION_ENABLED=false` (và Redeploy) để đóng cổng thu thập.
- Nếu có yêu cầu rút dữ liệu qua `/research/withdraw`, xử lý xóa khỏi `research.clips` + bucket `research-audio` trong tối đa **7 ngày làm việc**.
- Tuyệt đối không commit `data/audio_*`, `backups/`, hoặc bất kỳ file audio `.wav/.m4a/.webm/.ogg/.mp3` nào lên GitHub.
- Trong vòng **30 ngày sau bảo vệ luận văn**, xóa sạch dữ liệu giọng nói nghiên cứu và tiêu hủy ánh xạ mã rút lui.
