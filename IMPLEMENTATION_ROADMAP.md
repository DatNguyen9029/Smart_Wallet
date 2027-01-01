# IMPLEMENTATION_ROADMAP.md — Lộ trình Triển khai Luận văn 12 Tuần (Tối ưu Hoàn thành Sớm)

> **Tên đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Học phần:** Luận văn tốt nghiệp (khung tối đa 12 tuần — mục tiêu hoàn thành sớm)  
> **Triết lý triển khai:** Phát hiện rủi ro AI & Audio ngay từ Tuần 1 → Xây xong Pipeline AI hoàn chỉnh ngay Tuần 3–4 → Giữ các chức năng quản lý thu chi gọn nhẹ, đủ dùng → Khóa phạm vi sớm (Tuần 6–7) để dành quỹ thời gian lớn cho kiểm thử thực tế, thu thập/đánh giá 100 clip và viết báo cáo thuyết phục.  
> **Cập nhật tiến độ lần cuối:** 01/01/2027 (`27/27` test files — `131/131` unit tests PASS, `TEST_PLAN.md §2` đạt `27/27`, migration `0006` `250` quy tắc mặc định đã áp dụng lên Supabase Production, benchmark Cloudflare `B3` đạt `50/50` trên `Dev-50`, `49/50` trên `Edge-50` và `20/20` trên `OOS-20`).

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

## 1.1. Tóm tắt tiến độ hiện tại theo Phase & Cổng kiểm soát (01/01/2027)

| Phase / Cổng | Trạng thái | Bằng chứng chính / Hạng mục còn lại |
|---|---|---|
| **Phase 0A (Tuần 1)** | `HOÀN THÀNH` | Đã pilot Cloudflare (`P-01`/`P-02`), khóa dependency (`D-06`), triển khai Vercel Hobby (`sin1`, opt-out AI) + Supabase Free `ap-southeast-1`, chốt `S-01..S-04`, đã lưu minh chứng `docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`. |
| **Phase 0B / `Gate 1` (Tuần 2)** | `ĐẠT (G1)` | Khóa `P-01`/`P-02`, migrations `0001..0006` (`250` quy tắc mặc định), Auth/RLS (`verify:security` 19/19), PWA shell, `/research` dựng xong và khóa an toàn (`RESEARCH_COLLECTION_ENABLED=false`). |
| **Phase 1A (Tuần 3)** | `HOÀN THÀNH MỘT PHẦN` | Toàn bộ pipeline AI tối ưu `< 5s`, khôi phục âm vị `"Ý bạn là: ..."` chuyển `0ms`, rule engine phương ngữ 3 miền, confirm idempotent & IndexedDB offline đã xong; **chưa thu ≥ 30 clip âm thanh thật**. |
| **Phase 1B / `Gate 2` (Tuần 4)** | `CHƯA VƯỢT` | `/app/transactions`, `/app/categories` (`250` quy tắc mặc định, 34 icon & kéo thả), ablation văn bản `Dev-50` (`B0–B3`, trong đó `B3` đạt `44/50` `(a)` + `6/50` `(b)` = `50/50`) đã xong; **chưa thu & gán nhãn ≥ 50 clip âm thanh thật tập dev**. |
| **Phase 2 / `Gate 3` (Tuần 5)** | `CHƯA VƯỢT` | Đủ 4 nhóm chức năng + `/admin`; ngân hàng câu văn bản (`50 dev / 50 test / 50 edge / 20 OOS`) với `Edge-50 B3` đạt `49/50` (`98,0%`) và `OOS-20 B3` đạt `20/20` (`100,0%`); **chưa thu 100 clip thật & gán nhãn vàng**. |
| **Phase 3 / `Gate 4` (Tuần 6–7)** | `CHƯA VƯỢT` | `INV-11` (`27/27` files, `131/131` tests — `27/27` `TEST_PLAN.md §2`), `verify:security` (`19/19`) & `verify:e2e` (`16/16`) PASS (`01/01/2027`); `DEVICE_TEST_LOG.md` ghi `PASS` cho **Android #1 (`Redmi Note 15 5G`)** & **PC Admin (`Acer Nitro AN515-55`)**, xong `2/4` video demo (iPhone giữ `NEEDS REAL IPHONE VERIFICATION`). Còn lại: 2 video demo còn lại, `pg_dump`, Android #2 (nếu mượn được) & chốt đóng băng commit SHA. |
| **Phase 4 / `Gate 5` (Tuần 8–9)** | `CHƯA THỰC HIỆN` | Script đánh giá (`eval:ai`, `eval:stt`, `eval:study`) & `/app/study` đã sẵn sàng (khóa `--confirm-gate5-freeze`); chờ vượt Gate 4, dữ liệu 100 clip & khảo sát AB/BA. |
| **Phase 5A (Tuần 10–11)** | `ĐANG HOÀN THIỆN BẢN NHÁP` | Đã đồng bộ bản nháp Chương 1–6, Phụ lục, 52 TLTK, 21 hình PNG và `BAO_CAO_LUAN_VAN_VI_THONG_MINH_DRAFT.docx`; còn ô `[DATA: ...]` chờ Gate 4/5 & RQ3. |
| **Phase 5B (Tuần 12)** | `ĐANG HOÀN THIỆN BẢN NHÁP` | Đã có đề cương 18 slide, 12 câu hỏi phản biện và bản nháp `docs/thesis/SLIDE_BAO_VE_VI_THONG_MINH_DRAFT.pptx`; chờ cập nhật số liệu Gate 5 & diễn tập bảo vệ. |

---

## 2. Kế hoạch chi tiết theo từng Tuần & Vertical Slice

### Tuần 1 — Phase 0A: Pilot Kỹ thuật, Xác minh Hạ tầng & Chuẩn bị Consent
**Mục tiêu:** Loại bỏ rủi ro kỹ thuật lớn nhất trước khi xây ứng dụng thật.
- [x] **Xác minh tài khoản & điều khoản thực tế (0 VNĐ):** *(Đã xác minh Cloudflare Free kèm minh chứng `docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`, Vercel Hobby `https://smart-wallet-td.vercel.app` vùng `sin1` kèm tắt AI Training opt-out & chụp minh chứng, Supabase Free `ap-southeast-1`.)*
  - Tạo/kiểm tra tài khoản Cloudflare Workers AI Free (10.000 Neurons/ngày, không gắn thẻ/billing).
  - Kiểm tra tài khoản Vercel Hobby (chọn vùng `sin1` nếu hỗ trợ, kiểm tra & tắt Model Training opt-out + chụp ảnh lưu bằng chứng).
  - Tạo Supabase Free project tại vùng **`ap-southeast-1` (Singapore)** ngay từ đầu.
- [x] **Pilot Cloudflare Workers AI (`P-01`, `P-02`):** *(Đã pilot thực tế ngày 26/12/2026: `test1.m4a` qua `@cf/openai/whisper-large-v3-turbo` đạt `1.929ms`, `@cf/meta/llama-3.3-70b-instruct-fp8-fast` đạt `6/6` trên 6 câu thử nghiệm.)*
  - Chạy thử ~10–15 câu tiếng Việt tự thu trên Android Chrome thật (`audio/webm;codecs=opus`) và 1 mẫu `audio/mp4` (mô phỏng/mượn iOS nếu có) gửi tới Whisper (`@cf/openai/whisper` và `@cf/openai/whisper-large-v3-turbo`).
  - Ghi nhận: MIME nào giải mã trực tiếp được, chất lượng nhận dạng tiếng Việt, độ trễ và số Neurons thực tế mỗi lượt.
  - Chạy thử 2–3 model LLM free-eligible hỗ trợ JSON Mode (`json_object`/`json_schema`) trên transcript tiếng Việt, đo độ tuân thủ lược đồ và số Neurons/lượt.
- [x] **Xác minh phiên bản dependency (`D-06`):** *(Đã ghim trong `package.json` & `package-lock.json`: `next@16.5.3`, `react@19.3.1`, `typescript@6.0.3`, `tailwindcss@4.3.5`, `zod@4.6.7`, `@supabase/supabase-js@2.121.0`, `@supabase/ssr@0.12.7`, `vitest@5.1.2`, cùng `recharts@3.11.3`, `lucide-react@1.96.0` từ PR #11.)*
- [x] **Làm việc với GVHD (`S-01`..`S-04`):** *(`S-01`..`S-04` đã chốt `ACCEPTED / LOCKED`; `S-05` đang `IN PROGRESS (TEST IPHONE SỚM)`.)*

---

### Tuần 2 — Phase 0B: Nền tảng Bảo mật, PWA Shell & **Gate 1**
**Mục tiêu:** Chốt provider/model chính thức và dựng bộ khung an toàn.
- [x] **Khóa quyết định tại `DECISION_REGISTER.md`:** Đã chốt 1 model STT (`@cf/openai/whisper-large-v3-turbo`) + 1 model LLM (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`) trên Cloudflare Workers AI Free (`P-01`, `P-02`).
- [x] **Migration SQL nền tảng (`supabase/migrations/`):** Đã chạy `0001..0004` trên Supabase Free; người dùng xác nhận đã chạy `0005_category_icons_and_order.sql` ngày 27/12/2026.
- [x] **Auth & Bảo mật:** Đã triển khai Supabase SSR (`src/proxy.ts` + `getClaims()` phía server), đăng nhập Email + Mật khẩu, kiểm tra RLS chéo 2 tài khoản (`verify:security` 19/19 PASS trên `main`).
- [x] **PWA Shell:** Web App Manifest, bộ icon, Service Worker viết tay (`public/sw.js`), `/offline`, hướng dẫn Add to Home Screen iOS; Android Máy 1 đã xác nhận cài PWA *(iPhone vẫn `NEEDS REAL IPHONE VERIFICATION`)*.
- [x] **Trang thu âm nghiên cứu (`/research`):** Đã dựng xong `/research`, `/research/withdraw` & API kèm đồng thuận A/B và 10×10 batch (PR #9–#10); đang chủ động khóa `RESEARCH_COLLECTION_ENABLED=false` cho tới khi mở thu thập chính thức.
- **Tiêu chí vượt `Gate 1`:** Model ID Cloudflare 0 VNĐ đã khóa; xử lý `503 PROVIDER_QUOTA_EXCEEDED` hoạt động; Auth + RLS + PWA shell chạy trên Android thật; điều khoản & consent đã xác nhận.
- **Trạng thái Gate 1 (31/12/2026):** **ĐẠT (PASSED)** — đã khóa model 0 VNĐ, xử lý quota 503, Auth/RLS/PWA, chốt `S-01..S-04` và lưu minh chứng `docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`.

---

### Tuần 3 — Phase 1A: Triển khai Trọn vẹn Pipeline AI Cốt lõi (Trọng tâm số 1)
**Mục tiêu:** Luồng nhập giao dịch bằng giọng nói chạy được đầu-cuối sớm nhất có thể.
- [x] **Module ghi âm Cross-platform:** `audio-processor.ts` (WAV 16 kHz mono), `live-speech-preview.ts`, `live-pcm-sampler.ts`, `AudioFileDropzone.tsx`, `VoiceExpenseWorkbench.tsx` (kiểm tra Blob thực/size ≤ 2 MB, dừng `MediaStreamTrack`, xử lý lỗi quyền/đời sống micro).
- [x] **Backend Validate & AI Orchestrator:** `/api/ai/parse-voice`, `/api/ai/parse-text`, `/api/ai/stt-preview` (không ghi `ai_logs`), `CloudflareSTTProvider`, `CloudflareExtractionProvider`, `orchestrator.ts` (retry tối đa 1 lần khi JSON lỗi lược đồ).
- [x] **Deterministic Business Rules Engine (1 nguồn chân lý + Unit Test):** `money-normalizer.ts`, `date-normalizer.ts`, `category-mapper.ts`, `note-normalizer.ts`, `pipeline-rules.ts` kèm unit test Vitest PASS (`LEXICON_VERSION = "v1.0"`, `Asia/Ho_Chi_Minh`, `merchant > keyword`, `extract`/`clarify`/`reject`).
- [x] **Human-in-the-loop Confirm & Offline Draft:** Màn hình bản nháp (`ready_for_review`), làm rõ (`needs_clarification`), từ chối (`rejected`); `POST /api/transactions/confirm` idempotent theo `(user_id, request_id)` + `ai_logs` sạch PII; lưu bản nháp offline IndexedDB (TTL ≤ 24h).
- [ ] **Thu thập dữ liệu song song:** *Chưa xong thu clip* — đã hoàn thiện `docs/ANNOTATION_GUIDELINES.md`, `docs/CONSENT_FORM.md` và ngân hàng câu `data/sentence_bank_dev.csv`; **chưa thu ≥ 30 clip giọng nói thật**.

---

### Tuần 4 — Phase 1B: Tinh chỉnh Pipeline, Giao dịch + Mapping & **Gate 2**
**Mục tiêu:** Củng cố chất lượng AI trên tập dev và hoàn thiện phần quản lý giao dịch cốt lõi.
- [x] **Nhóm 1 — Quản lý giao dịch (đủ dùng):** `/app/transactions` (nhóm theo ngày kèm tổng phụ, khối riêng “Chưa xác định ngày”, lọc, tìm kiếm, icon danh mục & Bottom Sheet thêm/sửa/xóa).
- [x] **Nhóm 3 (Phần 1) — Danh mục & Mapping:** `/app/categories` (34 icon danh mục, `CategoryIconPicker`, kéo thả sắp xếp `SortableCategoryList` + bảng `category_mappings`).
- [ ] **Tinh chỉnh trên tập phát triển (dev):** *Hoàn thành một phần* — đã chạy đủ ablation `B0–B3` trên 50 câu văn bản `data/sentence_bank_dev.csv` tại `data/eval_results/dev_b*_full50.json` (`B3` đạt `41/50` nhóm `(a)` và `98,3%` Category Macro-F1); **chưa thu & gán nhãn ≥ 50 clip âm thanh thật**.
- [x] **Bắt đầu viết song song báo cáo:** Đã vượt mốc — hoàn thiện bản nháp Chương 1–6 + Phụ lục + 52 TLTK + 19 sơ đồ `.drawio`/PNG + `docs/thesis/BAO_CAO_LUAN_VAN_VI_THONG_MINH_DRAFT.docx` *(còn các ô `[DATA: ...]` chờ Gate 4/5 & RQ3)*.
- **Tiêu chí vượt `Gate 2`:** Audio thật trên Android Chrome chạy trọn vẹn đến bản nháp & xác nhận lưu; đủ xử lý lỗi + nhập chữ dự phòng; ≥ 50 clip dev đã gán nhãn và chốt chỉ tiêu.
- **Trạng thái Gate 2 (26/12/2026):** **CHƯA VƯỢT ĐẦY ĐỦ** — phần mềm pipeline AI & đánh giá văn bản `Dev-50` đã xong, đang chờ thu & gán nhãn ≥ 50 clip âm thanh thật tập dev.

---

### Tuần 5 — Phase 2: Hoàn thiện Chức năng Đủ dùng, Admin & **Gate 3**
**Mục tiêu:** Xong toàn bộ phạm vi phần mềm MVP và hoàn tất bộ dữ liệu đánh giá.
- [x] **Nhóm 3 (Phần 2) — Ngân sách tháng:** `/app/budgets` (hạn mức theo danh mục/tháng, cảnh báo 80%/100% `exact` only, đã nâng cấp tổng quan tháng, vạch 80%, sửa nhanh 1 chạm & icon danh mục).
- [x] **Nhóm 4 — Thống kê & Xuất CSV:** `/app/reports` (Recharts Donut + Cashflow, tách riêng `unknown`, xuất CSV UTF-8 BOM chống formula injection, đã nâng cấp chế độ `report`/`raw`, dấu phân cách `,`/`;` & `CsvExportSheet`).
- [x] **Trang Quản trị PC tối giản (`/admin`):** Quản lý user/vai trò (`user_roles`, Admin API `email_confirm: true`), danh mục mặc định kèm chọn icon, xem mapping/xung đột, xem `ai_logs` sạch PII; chặn user thường bằng `403`.
- [ ] **Hoàn tất bộ dữ liệu đánh giá:** *Hoàn thành một phần* — đã tạo xong ngân hàng câu văn bản (`sentence_bank_dev.csv` 50 câu, `sentence_bank_test.csv` 50 câu, `edge_cases_50.csv` 50 câu, `oos_cases_20.csv` 20 câu); **chưa thu âm 100 clip thật từ 10 người, chưa gỡ băng nhãn vàng và chưa đo đồng thuận nhãn**.
- **Tiêu chí vượt `Gate 3`:** Đủ 4 nhóm chức năng (mức đủ dùng) + Admin hoạt động ổn định; bộ dữ liệu 100 clip + 50 câu biên + OOS hoàn tất (hoặc phương án giảm mẫu được ghi nhận minh bạch).
- **Trạng thái Gate 3 (26/12/2026):** **CHƯA VƯỢT ĐẦY ĐỦ** — toàn bộ phần mềm MVP (4 nhóm + Admin + nâng cấp UI/UX/CSV/Icons/Live Voice) đã xong, đang chờ hoàn tất 100 clip âm thanh thật có nhãn vàng.

---

### Tuần 6–7 — Phase 3: Kiểm thử Toàn diện, Thiết bị Thật & **Gate 4 (Đóng băng Sớm)**
**Mục tiêu:** Đảm bảo chất lượng kỹ thuật, bảo mật và đóng băng hoàn toàn tính năng để dồn sức cho đánh giá số liệu.
- [x] **Kiểm thử tự động (Unit & Integration):** `INV-11` PASS trên `main` sau PR #15–#19 (`lint`, `typecheck`, `test` 26/26 files / 112/112 tests — `27/27` `TEST_PLAN.md §2`, `build`); `verify:e2e` (`16/16` PASS) ngày `31/12/2026`.
- [x] **Kiểm thử bảo mật & RLS:** `verify:security` (`19/19` PASS) và quét `.next/static` (`0` secret) đã pass ngày `31/12/2026`.
- [ ] **Kiểm thử thiết bị thật:** *Gần hoàn tất* — `DEVICE_TEST_LOG.md` đã ghi `PASS` toàn bộ mục **Android #1 (`Redmi Note 15 5G`, Chrome `159.0.8154.112`, `HyperOS 4.0.9.0`)** và **PC Admin (`Acer Nitro AN515-55`, `Windows 11 Pro`)** ngày `31/12/2026` (`ai_logs`: `n=41` voice ok, TB `5,24 s`, `p50: 4,77 s`, `p95: 7,80 s`). Còn lại: Android #2 (nếu mượn được); iPhone thật giữ `NEEDS REAL IPHONE VERIFICATION` (`D-03`, `S-05`).
- [ ] **Deploy HTTPS ổn định & Video demo dự phòng:** *Gần hoàn tất* — PR #19 đã merge vào `main` (`d56cb9c`) và deploy Production `https://smart-wallet-td.vercel.app`; đã quay `2/4` video demo dự phòng. Còn lại: 2 video demo (Ngân sách/Báo cáo/CSV & `/admin`), bản `pg_dump` backup chính thức & chốt đóng băng commit SHA.
- **Tiêu chí vượt `Gate 4`:** **Đóng băng phạm vi tính năng** (từ sau Gate 4 chỉ sửa bug); biên bản test chức năng/bảo mật/thiết bị đầy đủ; deploy ổn định; đã có video demo dự phòng.
- **Trạng thái Gate 4 (31/12/2026):** **CHƯA VƯỢT** — chỉ còn 2 video demo dự phòng (Ngân sách/Báo cáo/CSV & `/admin`), `pg_dump` backup, Android #2 (nếu mượn được) & chốt đóng băng commit SHA (iPhone giữ `NEEDS REAL IPHONE VERIFICATION`).

---

### Tuần 8–9 — Phase 4: Đánh giá AI Thực nghiệm & **Gate 5 (Trọng tâm thuyết phục)**
**Mục tiêu:** Tạo bộ số liệu thực nghiệm chặt chẽ, minh bạch và không gian lận cho báo cáo.
- [ ] **Đóng băng cấu hình đánh giá:** Chờ vượt Gate 4 & chốt git commit SHA, model ID Cloudflare, `prompt_version`, `schema_version`, `lexicon_version`, `category_mappings` và tham số inference.
- [ ] **Chạy đánh giá AI chính thức (đúng 1 lần trên tập test, chia đợt theo ngày nếu cần trong quỹ 10.000 Neurons/ngày):** *(Đã có sẵn `scripts/eval-stt-audio.mjs` và `scripts/eval-extraction.mjs` khóa cứng `--confirm-gate5-freeze`; **chưa chạy tập Test giữ kín**.)*
  - **Tầng STT (RQ1):** 50 clip tập test → WER âm tiết, CER (chuẩn hóa chính tả, không quy đổi tiền) + Accuracy/Exact-match trường số tiền sau chuẩn hóa.
  - **Tầng Trích xuất (RQ2):** 50 transcript chuẩn tập test + tách riêng 50 câu biên + tách riêng tập OOS → Accuracy/Exact-match tiền & ngày, Precision/Recall/Macro-F1 & confusion matrix loại/danh mục, đánh giá riêng ghi chú và hành vi làm rõ (`safe-clarification`, `false-extraction`, `false-clarification`).
  - **Thí nghiệm Ablation (B0 → B3):** Chạy cùng 50 transcript chuẩn tập test trên 4 cấu hình: `B0` (rule/regex không LLM), `B1` (LLM văn bản tự do), `B2` (LLM + JSON Schema + Zod + chuẩn hóa, không outcome/mapping), `B3` (pipeline đầy đủ).
  - **Tầng Đầu-cuối (End-to-End):** 50 clip test qua toàn bộ pipeline → bảng 4 nhóm `(a)` trích xuất chính xác, `(b)` từ chối/làm rõ đúng, `(c)` trích xuất sai, `(d)` lỗi kỹ thuật; kèm latency `p50`/`p95`, tỷ lệ hoàn thành không cần sửa và edit rate.
  - **Phân tích lỗi chi tiết:** Phân tích theo nhóm độ khó (`rõ / tự nhiên / khó`) và từng người nói (5 speaker), không suy rộng quá cỡ mẫu.
- [ ] **Khảo sát người dùng mô tả (RQ3):** *(Đã có sẵn `/app/study`, migration `0004_user_study_logs.sql`, `docs/USER_STUDY_PROTOCOL.md` và `scripts/aggregate-user-study.mjs`; **chưa chạy trên 5–10 tình nguyện viên thật**.)*
- **Tiêu chí vượt `Gate 5`:** Bộ bảng số liệu đầy đủ, truy xuất nguồn gốc rõ ràng, không chạy lại để làm đẹp kết quả, toàn bộ lỗi kỹ thuật được báo cáo trung thực.
- **Trạng thái Gate 5 (26/12/2026):** **CHƯA THỰC HIỆN** — công cụ đo đạc đã sẵn sàng, chờ dữ liệu 100 clip, vượt Gate 4 và khảo sát RQ3.

---

### Tuần 10–11 — Phase 5A: Hoàn thiện Báo cáo Luận văn (Cấu trúc chương gọn mạch lạc)
*(Tiến độ 26/12/2026: Đã hoàn thiện bản nháp 6 chương, Phụ lục, 52 TLTK, 19 sơ đồ `.drawio`/PNG và tệp Word `docs/thesis/BAO_CAO_LUAN_VAN_VI_THONG_MINH_DRAFT.docx`; còn chờ điền số liệu thật vào các ô `[DATA: CHỤP BỔ SUNG]`, `[DATA: GATE 4]`, `[DATA: GATE 5]`, `[DATA: RQ3]` và cập nhật phần nâng cấp UI/CSV/Icon/Live Voice.)*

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
- [ ] Chuẩn bị slide bảo vệ (nhấn mạnh kiến trúc kiểm soát AI + bảng ablation B0–B3 + số liệu 4 nhóm + demo trực tiếp kèm video dự phòng). *(Đã có đề cương 18 slide & 12 câu hỏi phản biện tại `docs/thesis/de_cuong_slide_va_hoi_dap_bao_ve.md`; chưa dựng tệp trình chiếu `.pptx` kèm số liệu Gate 5 & video demo.)*
- [ ] Diễn tập phản biện và hoàn tất bàn giao.
- [ ] Sau bảo vệ (trong vòng 30 ngày): thực hiện quy trình xóa sạch dữ liệu giọng nói nghiên cứu và tiêu hủy bảng ánh xạ mã rút lui đúng cam kết consent (`D-15`).
