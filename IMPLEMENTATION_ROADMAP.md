# IMPLEMENTATION_ROADMAP.md — Lộ trình Triển khai Luận văn 12 Tuần (Tối ưu Hoàn thành Sớm)

> **Tên đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Học phần:** Luận văn tốt nghiệp (khung tối đa 12 tuần — mục tiêu hoàn thành sớm)  
> **Triết lý triển khai:** Phát hiện rủi ro AI & Audio ngay từ Tuần 1 → Xây xong Pipeline AI hoàn chỉnh ngay Tuần 3–4 → Giữ các chức năng quản lý thu chi gọn nhẹ, đủ dùng → Khóa phạm vi sớm (Tuần 6–7) để dành quỹ thời gian lớn cho kiểm thử thực tế, thu thập/đánh giá 100 clip và viết báo cáo thuyết phục.

---

## 1. Tổng quan tiến độ theo Phase và Cổng kiểm soát (G1–G5)

```mermaid
gantt
    title Lộ trình 12 tuần tối ưu sớm — Ví Thông Minh (Smart Wallet)
    dateFormat YYYY-MM-DD
    axisFormat W%W
    section Phase 0: Pilot & Gate 1
    Pilot Cloudflare AI + Audio Android + Verify Stack   :p0a, 2027-01-04, 7d
    Khóa Model ID + Auth/RLS/PWA + Consent (G1)          :p0b, after p0a, 7d
    section Phase 1: Pipeline AI Cốt lõi
    Pipeline AI End-to-End + Rules + Idempotent Confirm  :p1a, after p0b, 7d
    Tinh chỉnh Rules + CRUD/Mapping + Dev 50 clip (G2)   :p1b, after p1a, 7d
    section Phase 2: Chức năng Đủ dùng & Dữ liệu
    Ngân sách + Báo cáo/CSV + Admin + Đủ 100 clip (G3)   :p2, after p1b, 7d
    section Phase 3: Kiểm thử & Đóng băng sớm
    Test Android/iPhone + RLS + Deploy + Video Demo (G4) :p3, after p2, 14d
    section Phase 4: Đánh giá AI Thực nghiệm
    Freeze + Test 50 clip + Ablation B0-B3 + AB/BA (G5)  :p4, after p3, 14d
    section Phase 5: Báo cáo & Bảo vệ
    Hoàn thiện Báo cáo Luận văn + Sửa góp ý GVHD         :p5a, after p4, 14d
    Dự phòng + Slide + Diễn tập phản biện                :p5b, after p5a, 7d
```

*(Lưu ý: Mốc ngày trên biểu đồ mang tính minh họa trục 12 tuần; thời điểm bắt đầu thực tế bám theo lịch giao đề tài của Trường CNTT&TT, ĐH Cần Thơ.)*

---

## 2. Kế hoạch chi tiết theo từng Tuần & Vertical Slice

### Tuần 1 — Phase 0A: Pilot Kỹ thuật, Xác minh Hạ tầng & Chuẩn bị Consent
**Mục tiêu:** Loại bỏ rủi ro kỹ thuật lớn nhất trước khi xây ứng dụng thật.
- [ ] **Xác minh tài khoản & điều khoản thực tế (0 VNĐ):**
  - Tạo/kiểm tra tài khoản Cloudflare Workers AI Free (10.000 Neurons/ngày, không gắn thẻ/billing).
  - Kiểm tra tài khoản Vercel Hobby (chọn vùng `sin1` nếu hỗ trợ, kiểm tra & tắt Model Training opt-out + chụp ảnh lưu bằng chứng).
  - Tạo Supabase Free project tại vùng **`ap-southeast-1` (Singapore)** ngay từ đầu.
- [ ] **Pilot Cloudflare Workers AI (`P-01`, `P-02`):**
  - Chạy thử ~10–15 câu tiếng Việt tự thu trên Android Chrome thật (`audio/webm;codecs=opus`) và 1 mẫu `audio/mp4` (mô phỏng/mượn iOS nếu có) gửi tới Whisper (`@cf/openai/whisper` và `@cf/openai/whisper-large-v3-turbo`).
  - Ghi nhận: MIME nào giải mã trực tiếp được, chất lượng nhận dạng tiếng Việt, độ trễ và số Neurons thực tế mỗi lượt.
  - Chạy thử 2–3 model LLM free-eligible hỗ trợ JSON Mode (`json_object`/`json_schema`) trên transcript tiếng Việt, đo độ tuân thủ lược đồ và số Neurons/lượt.
- [ ] **Xác minh phiên bản dependency (`D-06`):** Kiểm tra phiên bản khả dụng trên `npm` của Next.js, React, TypeScript, Tailwind CSS, Zod, `@supabase/supabase-js`, `@supabase/ssr`, cài đặt dự án khởi tạo và khóa bằng `package-lock.json`.
- [ ] **Làm việc với GVHD (`S-01`..`S-04`):** Xin xác nhận tên đề tài mới, cỡ mẫu 100 clip, nội dung đồng thuận A/B tách biệt, điều khoản Vercel Hobby và quy trình chuyển/xóa/rút dữ liệu theo Luật 91/2025/QH15 & NĐ 356/2025/NĐ-CP.

---

### Tuần 2 — Phase 0B: Nền tảng Bảo mật, PWA Shell & **Gate 1**
**Mục tiêu:** Chốt provider/model chính thức và dựng bộ khung an toàn.
- [ ] **Khóa quyết định tại `DECISION_REGISTER.md`:** Chốt 1 model STT + 1 model LLM trên Cloudflare Workers AI Free (`P-01`, `P-02`).
- [ ] **Migration SQL nền tảng (`supabase/migrations/`):** Tạo 6 bảng nghiệp vụ (`user_roles`, `categories`, `transactions`, `category_mappings`, `budgets`, `ai_logs`), hàm `is_admin()`, toàn bộ `CHECK`/`UNIQUE` constraint, index, chính sách RLS và dữ liệu seed danh mục/mapping mặc định.
- [ ] **Auth & Bảo mật:** Triển khai Supabase SSR (`proxy.ts` + xác thực phiên phía server), đăng nhập Email + Mật khẩu, kiểm tra RLS chéo 2 tài khoản demo.
- [ ] **PWA Shell:** Web App Manifest, bộ icon, Service Worker viết tay chỉ cache app shell tĩnh, kiểm tra cài đặt PWA trên Android Chrome thật + giao diện hướng dẫn Add to Home Screen cho iOS Safari.
- [ ] **Trang thu âm nghiên cứu (`/research`):** Chỉ mở thu thập chính thức sau khi GVHD xác nhận `S-03`, `S-04`.
- **Tiêu chí vượt `Gate 1`:** Model ID Cloudflare 0 VNĐ đã khóa; xử lý `503 PROVIDER_QUOTA_EXCEEDED` hoạt động; Auth + RLS + PWA shell chạy trên Android thật; điều khoản & consent đã xác nhận.

---

### Tuần 3 — Phase 1A: Triển khai Trọn vẹn Pipeline AI Cốt lõi (Trọng tâm số 1)
**Mục tiêu:** Luồng nhập giao dịch bằng giọng nói chạy được đầu-cuối sớm nhất có thể.
- [ ] **Module ghi âm Cross-platform:** `getUserMedia()`, `MediaRecorder.isTypeSupported()`, kiểm tra Blob thực/size ≤ 2 MB/thời lượng 3–7s, dừng toàn bộ `MediaStreamTrack`, xử lý chuyển app/từ chối quyền.
- [ ] **Backend Validate & AI Orchestrator:**
  - `POST /api/ai/parse-voice` (kiểm tra magic bytes, kích thước, thời lượng) và `POST /api/ai/parse-text` (ô nhập câu chữ dự phòng).
  - Triển khai `CloudflareSTTProvider` (`STTProvider`) và `CloudflareExtractionProvider` (`ExtractionProvider`), retry tối đa 1 lần khi JSON lỗi lược đồ.
- [ ] **Deterministic Business Rules Engine (1 nguồn chân lý + Unit Test):**
  - Chuẩn hóa số tiền tiếng Việt & `LEXICON_VERSION = "v1.0"` cho từ lóng (hỏi lại khi mơ hồ, cảnh báo ngoài ngưỡng 1.000–10.000.000 VND).
  - Chuẩn hóa ngày tương đối phía server (`Asia/Ho_Chi_Minh`, chặn ngày tương lai, `unknown` → `NULL`).
  - Đối chiếu whitelist danh mục + `category_mappings` (`merchant > keyword`, ranh giới từ tiếng Việt, gắn cờ xung đột).
  - Xử lý 3 nhánh phản hồi `extract` / `clarify` / `reject` (từ chối nhiều giao dịch/câu).
- [ ] **Human-in-the-loop Confirm & Offline Draft:**
  - Màn hình Bản nháp (`ready_for_review`), Làm rõ (`needs_clarification`), Từ chối (`rejected`).
  - `POST /api/transactions/confirm` idempotent theo `(user_id, request_id)` + cập nhật `ai_logs` (ghi `edited_fields`, không ghi PII/audio/transcript).
  - Lưu bản nháp chưa gửi vào IndexedDB khi offline (TTL ≤ 24 giờ, gửi lại thủ công giữ nguyên `request_id`).
- [ ] **Thu thập dữ liệu song song:** Đạt mốc ≥ 30 clip đầu tiên và hoàn thiện tài liệu Hướng dẫn gán nhãn.

---

### Tuần 4 — Phase 1B: Tinh chỉnh Pipeline, Giao dịch + Mapping & **Gate 2**
**Mục tiêu:** Củng cố chất lượng AI trên tập dev và hoàn thiện phần quản lý giao dịch cốt lõi.
- [ ] **Nhóm 1 — Quản lý giao dịch (đủ dùng):** Danh sách giao dịch theo tháng + khối riêng “Chưa xác định ngày”, lọc (tháng, loại, danh mục, trạng thái ngày), tìm kiếm ghi chú, thêm/sửa/xóa nhập tay.
- [ ] **Nhóm 3 (Phần 1) — Danh mục & Mapping:** Quản lý danh mục cá nhân và bảng `category_mappings` (merchant/keyword) gắn trực tiếp với pipeline AI.
- [ ] **Tinh chỉnh trên tập phát triển (dev):** Đạt mốc ≥ 50 clip có nhãn vàng (5 người đầu tiên thuộc tập dev), chạy thử pipeline trên tập dev để tối ưu prompt, lexicon từ lóng, quy tắc ngày/mapping và chốt chỉ tiêu tham chiếu.
- [ ] **Bắt đầu viết song song báo cáo:** Hoàn thiện bản nháp Chương 1 (Tổng quan & Đặt vấn đề) và Chương 2 (Cơ sở lý thuyết & Thiết kế hệ thống).
- **Tiêu chí vượt `Gate 2`:** Audio thật trên Android Chrome chạy trọn vẹn đến bản nháp & xác nhận lưu; đủ xử lý lỗi + nhập chữ dự phòng; ≥ 50 clip dev đã gán nhãn và chốt chỉ tiêu.

---

### Tuần 5 — Phase 2: Hoàn thiện Chức năng Đủ dùng, Admin & **Gate 3**
**Mục tiêu:** Xong toàn bộ phạm vi phần mềm MVP và hoàn tất bộ dữ liệu đánh giá.
- [ ] **Nhóm 3 (Phần 2) — Ngân sách tháng:** Đặt hạn mức theo danh mục/tháng + cảnh báo 80%/100% (chỉ tính chi đã xác nhận `date_status = 'exact'`).
- [ ] **Nhóm 4 — Thống kê & Xuất CSV:** Tổng thu/chi (`exact`), mục riêng `unknown`, 2 biểu đồ gọn nhẹ (danh mục + thời gian), xuất CSV UTF-8 BOM chống formula injection.
- [ ] **Trang Quản trị PC tối giản (`/admin`):** Quản lý user/vai trò (`user_roles`, tạo tài khoản qua Admin API `email_confirm: true`), danh mục mặc định, xem mapping/xung đột, xem `ai_logs` và ca lỗi; chặn user thường bằng `403`.
- [ ] **Hoàn tất bộ dữ liệu đánh giá:**
  - Đủ **100 clip** (50 dev / 50 test speaker-disjoint — giữ kín hoàn toàn 50 clip tập test!).
  - Hoàn thiện **50 câu văn bản biên** và **tập OOS (nhiều giao dịch trong một câu)**.
  - Hoàn tất gán nhãn vàng + thực hiện kiểm tra đồng thuận (kiểm tra chéo 20–30% nếu có người thứ 2, hoặc gán lại 30% phân tầng sau ≥ 7 ngày để tính intra-annotator agreement).
- **Tiêu chí vượt `Gate 3`:** Đủ 4 nhóm chức năng (mức đủ dùng) + Admin hoạt động ổn định; bộ dữ liệu 100 clip + 50 câu biên + OOS hoàn tất (hoặc phương án giảm mẫu được ghi nhận minh bạch).

---

### Tuần 6–7 — Phase 3: Kiểm thử Toàn diện, Thiết bị Thật & **Gate 4 (Đóng băng Sớm)**
**Mục tiêu:** Đảm bảo chất lượng kỹ thuật, bảo mật và đóng băng hoàn toàn tính năng để dồn sức cho đánh giá số liệu.
- [ ] **Kiểm thử tự động (Unit & Integration):** Chạy đầy đủ bộ test quy tắc tiền/ngày/mapping/ngân sách/CSV/Zod/idempotency (xem `TEST_PLAN.md`).
- [ ] **Kiểm thử bảo mật & RLS:** Kiểm tra chéo 2 tài khoản thường, kiểm tra `403` trên `/api/admin/*`, quét bundle client không có secret, kiểm tra `ai_logs` không chứa audio/transcript/PII/signed URL.
- [ ] **Kiểm thử thiết bị thật:**
  - Test trên ít nhất **2 thiết bị Android Chrome thật** (ghi rõ model, Android/Chrome version, MIME thực tế, upload, mất mạng, cài PWA).
  - **Kế hoạch mượn iPhone thật (`D-03`):** Mượn iPhone (bạn bè/gia đình/lab) kiểm thử Safari tab + PWA Home Screen (xin quyền, thu hồi quyền, đóng/mở lại PWA, ghi âm, MIME thực tế `audio/mp4`, upload & STT). Nếu chưa mượn được trước Gate 4, báo GVHD (`S-05`) và ghi rõ giới hạn kiểm thử trong báo cáo.
- [ ] **Deploy HTTPS ổn định & Video demo dự phòng:** Kiểm tra Deployment Summary trên Vercel, kiểm tra `pg_dump` backup Supabase Free, quay video demo các luồng chính dự phòng cho buổi bảo vệ.
- **Tiêu chí vượt `Gate 4`:** **Đóng băng phạm vi tính năng** (từ sau Gate 4 chỉ sửa bug); biên bản test chức năng/bảo mật/thiết bị đầy đủ; deploy ổn định; đã có video demo dự phòng.

---

### Tuần 8–9 — Phase 4: Đánh giá AI Thực nghiệm & **Gate 5 (Trọng tâm thuyết phục)**
**Mục tiêu:** Tạo bộ số liệu thực nghiệm chặt chẽ, minh bạch và không gian lận cho báo cáo.
- [ ] **Đóng băng cấu hình đánh giá:** Ghi cứng git commit, model ID Cloudflare (STT & LLM), `prompt_version`, `schema_version`, `lexicon_version`, bảng `category_mappings` và các tham số/ngưỡng.
- [ ] **Chạy đánh giá AI chính thức (đúng 1 lần trên tập test, chia đợt theo ngày nếu cần trong quỹ 10.000 Neurons/ngày):**
  - **Tầng STT (RQ1):** 50 clip tập test → WER âm tiết, CER (chuẩn hóa chính tả, không quy đổi tiền) + Accuracy/Exact-match trường số tiền sau chuẩn hóa.
  - **Tầng Trích xuất (RQ2):** 50 transcript chuẩn tập test + tách riêng 50 câu biên + tách riêng tập OOS → Accuracy/Exact-match tiền & ngày, Precision/Recall/Macro-F1 & confusion matrix loại/danh mục, đánh giá riêng ghi chú và hành vi làm rõ (`safe-clarification`, `false-extraction`, `false-clarification`).
  - **Thí nghiệm Ablation (B0 → B3):** Chạy cùng 50 transcript chuẩn tập test trên 4 cấu hình: `B0` (rule/regex không LLM), `B1` (LLM văn bản tự do), `B2` (LLM + JSON Schema + Zod + chuẩn hóa, không outcome/mapping), `B3` (pipeline đầy đủ).
  - **Tầng Đầu-cuối (End-to-End):** 50 clip test qua toàn bộ pipeline → bảng 4 nhóm `(a)` trích xuất chính xác, `(b)` từ chối/làm rõ đúng, `(c)` trích xuất sai, `(d)` lỗi kỹ thuật; kèm latency `p50`/`p95`, tỷ lệ hoàn thành không cần sửa và edit rate.
  - **Phân tích lỗi chi tiết:** Phân tích theo nhóm độ khó (`rõ / tự nhiên / khó`) và từng người nói (5 speaker), không suy rộng quá cỡ mẫu.
- [ ] **Khảo sát người dùng mô tả (RQ3):** 5–10 tình nguyện viên thực hiện cùng bộ 5 giao dịch bằng cả nhập tay và giọng nói theo thứ tự **AB/BA cân bằng**, ghi log tự động thời gian hoàn thành, số thao tác chủ động, số lần sửa, lỗi kỹ thuật và thang Likert hài lòng.
- **Tiêu chí vượt `Gate 5`:** Bộ bảng số liệu đầy đủ, truy xuất nguồn gốc rõ ràng, không chạy lại để làm đẹp kết quả, toàn bộ lỗi kỹ thuật được báo cáo trung thực.

---

### Tuần 10–11 — Phase 5A: Hoàn thiện Báo cáo Luận văn (Cấu trúc chương gọn mạch lạc)
**Đề xuất bố cục báo cáo (mạch lạc theo chuẩn Niên luận / Luận văn Kỹ thuật phần mềm):**
- **Chương 1. Mở đầu:** Đặt vấn đề, khảo sát hiện trạng (MISA, MoneyLover), mục tiêu, câu hỏi nghiên cứu (RQ1–RQ3), phạm vi & đóng góp.
- **Chương 2. Cơ sở lý thuyết và Công nghệ:** PWA & `MediaRecorder` đa nền tảng, kiến trúc STT (Whisper) & LLM Structured Output, kiểm soát đầu ra AI (JSON Schema, Zod, Mixed-Initiative Human-in-the-loop), bảo mật RLS & quyền riêng tư giọng nói.
- **Chương 3. Phân tích và Thiết kế Hệ thống:** Kiến trúc tổng thể, thiết kế Pipeline AI 2 tầng + bộ quy tắc xác định tiếng Việt, thiết kế CSDL PostgreSQL + RLS + Idempotency, đặc tả API và giao diện gọn nhẹ.
- **Chương 4. Triển khai Hệ thống:** Hiện thực ứng dụng, tích hợp Cloudflare Workers AI Free (0 VNĐ/tháng), xử lý lỗi & ngoại tuyến, triển khai Vercel Hobby + Supabase Free và kết quả kiểm thử hệ thống/bảo mật/thiết bị thật.
- **Chương 5. Thực nghiệm và Đánh giá AI:** Thiết kế bộ dữ liệu 100 clip (+ 50 câu biên + OOS), kết quả tách tầng STT (RQ1), Trích xuất & Ablation B0–B3 (RQ2), Đầu-cuối 4 nhóm, Khảo sát người dùng AB/BA (RQ3), phân tích lỗi và thảo luận hạn chế (gồm cả phạm vi kiểm thử iOS và quy mô mẫu).
- **Chương 6. Kết luận và Hướng phát triển:** Tổng kết kết quả đạt được theo từng RQ và hướng mở rộng.
- [ ] Rà soát đồng bộ số liệu giữa báo cáo, script đánh giá và `DECISION_REGISTER.md`; chỉnh sửa theo góp ý của GVHD.

---

### Tuần 12 — Phase 5B: Dự phòng, Slide & Bảo vệ
- [ ] Dự phòng xử lý sự cố phát sinh, đóng gói mã nguồn + SQL migration + hướng dẫn chạy reproducible.
- [ ] Chuẩn bị slide bảo vệ (nhấn mạnh kiến trúc kiểm soát AI + bảng ablation B0–B3 + số liệu 4 nhóm + demo trực tiếp kèm video dự phòng).
- [ ] Diễn tập phản biện và hoàn tất bàn giao.
- [ ] Sau bảo vệ (trong vòng 30 ngày): thực hiện quy trình xóa sạch dữ liệu giọng nói nghiên cứu và tiêu hủy bảng ánh xạ mã rút lui đúng cam kết consent (`D-15`).
