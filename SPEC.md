# SPEC.md — Đặc tả Kỹ thuật & Nghiệp vụ: Ví Thông Minh (Smart Wallet)

> **Tên đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Học phần:** Luận văn tốt nghiệp — Ngành Kỹ thuật phần mềm, ĐH Cần Thơ  
> **Phiên bản đặc tả:** 1.1 (đồng bộ với `AGENTS.md`, `DECISION_REGISTER.md` ngày 01/01/2027)  
> **Nguyên tắc thiết kế:** **AI cốt lõi sâu — quản lý thu chi đủ dùng — kiểm thử & đánh giá thực nghiệm thuyết phục — ngân sách 0 VNĐ/tháng.**

---

## 1. Tổng quan sản phẩm và Phạm vi

### 1.1. Mục tiêu sản phẩm
Xây dựng **Cross-platform Progressive Web App (PWA)** cho phép người dùng ghi nhận chi tiêu cá nhân bằng một câu nói tiếng Việt ngắn (3–7 giây), ví dụ: *“Sáng nay ăn phở bốn lăm ngàn”*. Hệ thống thực hiện chu trình kiểm soát đầu ra AI hoàn chỉnh:

`Ghi âm (hoặc nhập câu chữ dự phòng) → Upload HTTPS (validate phía server) → STT (Whisper) → Trích xuất JSON theo lược đồ (LLM) → Kiểm tra & chuẩn hóa xác định (Zod + Business Rules + Mapping) → Bản nháp (extract / clarify / reject) → Người dùng xem, sửa và xác nhận → Lưu giao dịch idempotent vào PostgreSQL + ghi ai_logs`.

### 1.2. Trọng tâm và mức độ triển khai

| Nhóm tính năng | Mức độ ưu tiên | Phạm vi cụ thể |
|---|---|---|
| **Trọng tâm 1: Pipeline AI nhập giao dịch bằng giọng nói** | **Rất cao (Core Thesis)** | Ghi âm đa nền tảng (`MediaRecorder` + kiểm tra MIME thực), fallback nhập câu chữ, upload ≤ 2 MB, pipeline 2 bước tách biệt (`STTProvider` → `ExtractionProvider` trên Cloudflare Workers AI Free), Zod + chuẩn hóa tiền/từ lóng/ngày/mapping/xung đột, 3 trạng thái phản hồi (`extract`, `clarify`, `reject`), Human-in-the-loop xác nhận, lưu idempotent theo `request_id`, offline draft IndexedDB ≤ 24 giờ, ghi `ai_logs` sạch PII. |
| **Trọng tâm 2: Hệ thống thu thập & đánh giá AI** | **Rất cao (Core Thesis)** | Trang `/research` có đồng thuận A/B tách biệt, Anonymous Sign-In, mã người tham gia giả danh + mã rút lui, thu mục tiêu 100 clip speaker-disjoint (50 dev / 50 test), script đánh giá tách tầng (STT WER/CER, Extraction Accuracy/Macro-F1, Ablation B0–B3, End-to-End 4 nhóm) và kịch bản khảo sát AB/BA. |
| **Chức năng quản lý giao dịch (Nhóm 1)** | **Đủ dùng (Lean)** | Thêm/xem/sửa/xóa giao dịch thu/chi; nhập tay; lọc theo tháng, loại thu/chi, danh mục, trạng thái ngày (`exact`/`unknown`); tìm kiếm theo từ khóa ghi chú. |
| **Danh mục, Mapping & Ngân sách (Nhóm 3)** | **Đủ dùng (Lean + Hỗ trợ AI)** | Danh mục whitelist (mặc định + của user); quản lý bảng `category_mappings` (merchant/keyword → danh mục, ưu tiên merchant, gắn cờ xung đột); đặt ngân sách tháng theo danh mục kèm cảnh báo 80% và 100% (chỉ tính chi đã xác nhận có ngày `exact`). |
| **Thống kê & Xuất CSV (Nhóm 4)** | **Đủ dùng (Lean)** | Tổng thu, tổng chi, số dư theo tháng; 1 biểu đồ theo danh mục + 1 biểu đồ theo thời gian; tách riêng mục “Giao dịch chưa xác định ngày”; xuất CSV chỉ gồm dữ liệu của user hiện tại (UTF-8 BOM + chống formula injection). |
| **Trang Quản trị PC tối giản** | **Đủ dùng (Lean)** | Quản lý tài khoản & phân quyền (`user_roles`, tạo user qua Admin API `email_confirm: true`), quản lý danh mục mặc định, xem bảng mapping/cờ xung đột, xem `ai_logs` và thống kê lỗi kỹ thuật. **Admin không xem giao dịch cá nhân của user.** |

### 1.3. Ngoài phạm vi (Out of Scope)
Không triển khai trong MVP: OCR hóa đơn, liên kết ngân hàng/đọc SMS ngân hàng, xử lý nhiều giao dịch trong một câu nói (chỉ từ chối rõ ràng), dự báo chi tiêu, phát hiện gian lận/bất thường, fine-tune/huấn luyện mô hình, ghi âm nền, ứng dụng Mobile Native (APK/iOS app), giao diện web đầy đủ cho người dùng cuối trên PC.

---

## 2. Kiến trúc tổng thể và Stack công nghệ

### 2.1. Sơ đồ kiến trúc

```mermaid
flowchart LR
    subgraph Client["PWA Client (Android Chrome / iOS Safari / PC Admin)"]
        UI["Next.js App Router UI (Mobile-first)"]
        REC["Audio Recorder (getUserMedia + MediaRecorder)"]
        SW["Service Worker (App Shell Only)"]
        IDB["IndexedDB Drafts (TTL ≤ 24h, Manual Retry)"]
    end

    subgraph Server["Vercel Functions (Next.js Route Handlers - Node.js Runtime)"]
        AUTH["Session & Role Guard (@supabase/ssr + getClaims)"]
        VAL["Audio & Input Validator (Magic Bytes, Size ≤ 2MB, Duration)"]
        PIPE["AI Orchestrator"]
        RULES["Deterministic Rules Engine (Money/Slang, Date VN, Mapping, Zod)"]
    end

    subgraph AI["Cloudflare Workers AI Free (10,000 Neurons/day)"]
        CF_STT["STTProvider: Whisper"]
        CF_LLM["ExtractionProvider: LLM JSON Mode"]
    end

    subgraph Data["Supabase Free (ap-southeast-1 Singapore)"]
        PG["PostgreSQL + RLS + Idempotency"]
        SB_AUTH["Supabase Auth (Email/Pass + Anonymous /research)"]
        SB_ST["Private Storage (app-audio, research-audio)"]
    end

    UI --> REC --> VAL
    UI <--> IDB
    VAL --> AUTH --> PIPE
    PIPE --> CF_STT --> CF_LLM --> RULES
    RULES -->|Draft Ready / Clarify / Reject| UI
    UI -->|User Confirm + request_id| AUTH --> PG
    PIPE -->|Metadata only, no PII/audio/transcript| PG
    VAL -.->|Temporary/Consent B only| SB_ST
```

### 2.2. Stack công nghệ và Baseline phiên bản

> **Lưu ý (`D-06`):** Các phiên bản dưới đây kế thừa từ Đề cương v1.1 ở trạng thái **`NEEDS VERIFICATION`**. Khi khởi tạo mã nguồn ở Tuần 1, phải kiểm tra phiên bản thực tế trên `npm`, xác minh tương thích rồi ghim chính xác trong `package.json` và `package-lock.json` (`npm ci`).

| Lớp | Công nghệ | Baseline tham khảo (`NEEDS VERIFICATION`) | Ghi chú ràng buộc |
|---|---|---|---|
| Frontend / PWA | Next.js App Router, React, TypeScript | Next.js 16.5.3, React 19.3.1, TypeScript 6.0.3 | Một codebase duy nhất; TypeScript `strict: true` |
| Styling | Tailwind CSS | Tailwind CSS 4.3.5 | Mobile-first; chỉ dùng shadcn/ui khi thực sự cần |
| Validation | Zod | Zod 4.6.7 | Kiểm tra mọi input và mọi JSON output từ LLM |
| Backend | Next.js Route Handlers (Node.js Runtime) | Node.js 24.x (kiểm tra tương thích Vercel) | Không dùng Pages Router API Routes |
| Database / Auth / Storage | Supabase | `@supabase/supabase-js` 2.121.0, `@supabase/ssr` 0.127 (ghim chặt nhánh 0.x) | Migration SQL thuần; không Prisma; bắt buộc RLS; dùng `proxy.ts` + `getClaims()` theo tài liệu hiện hành |
| Hosting | Vercel Hobby | Gói `$0` (`*.vercel.app` + HTTPS) | Chọn vùng `sin1` nếu hỗ trợ; opt-out AI training + lưu bằng chứng |
| AI Provider | Cloudflare Workers AI Free | 10.000 Neurons/ngày (`P-01`, `P-02`) | Model ID cụ thể khóa tại Gate 1; không gắn thẻ/billing |

---

## 3. Đặc tả Cross-platform PWA, Audio và Offline

### 3.1. Ma trận nền tảng mục tiêu
- **Android:** Google Chrome (tác giả có máy thật, kiểm thử trực tiếp xuyên suốt).
- **iOS:** Safari tab và PWA cài qua *Add to Home Screen* (thiết kế tương thích hoàn toàn, nhưng trạng thái hiện tại là `NEEDS REAL IPHONE VERIFICATION` do chưa có máy iPhone cá nhân — cần mượn iPhone thật kiểm thử trước khi công bố xác minh hỗ trợ iOS).
- **PC:** Chrome/Edge cho trang `/admin`.

### 3.2. Chuẩn ghi âm và kiểm tra Audio (Client + Server)
1. **Không sử dụng Web Speech API (`SpeechRecognition`)** làm STT chính (`D-08`).
2. **Xin quyền đúng lúc:** Chỉ gọi `navigator.mediaDevices.getUserMedia({ audio: true })` sau thao tác nhấn nút ghi âm của người dùng.
3. **Chọn MIME động:** Duyệt danh sách ưu tiên bằng `MediaRecorder.isTypeSupported()`:
   - Ứng viên Android/Desktop: `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`.
   - Ứng viên iOS Safari: `audio/mp4;codecs=mp4a.40.2`, `audio/mp4`.
   - Nếu không có MIME nào khớp hoặc `MediaRecorder` không khả dụng → hiển thị hướng dẫn và chuyển ngay sang **ô nhập câu chữ dự phòng**.
4. **Giới hạn cứng & Tiền xử lý âm thanh tốc độ cao (`INV-09`, mục tiêu `< 5s`):**
   - Thời lượng mục tiêu: **3–7 giây** (warm-up micro `180ms`, giữ đuôi dừng ngắn `100ms`, tự dừng mềm ở `8 giây`; từ chối `< 0.8 giây` hoặc `> 10 giây`; báo rõ giới hạn 3–7 giây trên UI).
   - Tiền xử lý WAV 16 kHz phía client (`audio-processor.ts`): giải mã sang **16 kHz mono 16-bit PCM WAV**, khử thành phần một chiều (DC offset removal), cắt khoảng lặng thừa ở đầu/cuối kẹp an toàn trong `[850ms, 9950ms]` cho bản ghi hợp lệ (`>= 800ms`) và chuẩn hóa biên độ đỉnh (khuếch đại có trần `2.5x` khi `isTooNoisy && peak < 0.25`, bỏ khuếch đại khi `isTooNoisy && peak >= 0.25`) nhằm giảm dung lượng upload và thời gian giải mã Whisper.
   - Chống tranh chấp micro trên di động: tắt hoàn toàn gọi ngầm `/api/ai/stt-preview` trong lúc ghi âm và tắt `SpeechRecognition` song song trên Android/iOS (`isDesktopLiveSpeechEligible()`); giữ thanh sóng âm 16 cột trực tiếp trên cả mobile lẫn PC và chỉ bật hộp phụ đề xem trước trực tiếp trên PC/Desktop Chrome.
   - Dung lượng tối đa: **2 MB (2.097.152 bytes)** — thấp hơn ngưỡng payload 4,5 MB của Vercel Functions.
   - Bắt buộc dừng toàn bộ `MediaStreamTrack` (`track.stop()`) ngay khi kết thúc, hủy hoặc khi `visibilitychange` (người dùng chuyển app/khóa màn hình).
5. **Kiểm tra 2 lớp ở Backend:**
   - Kiểm tra kích thước thực tế (`0 < bytes ≤ 2.097.152`).
   - Kiểm tra **magic bytes / file signature** (WebM EBML `1A 45 DF A3`, MP4/M4A `ftyp` ở offset 4, OGG `4F 67 67 53`, WAV `RIFF...WAVE`) — không tin mù quáng `Content-Type` hay đuôi file client gửi.
   - Xác minh thời lượng audio phía server (parse header container hoặc kiểm tra ngưỡng hợp lý theo bitrate/container — kiểm chứng cụ thể ở Pilot Tuần 1).

### 3.3. Service Worker và Bản nháp Offline (`INV-08`)
- **Service Worker viết tay tối giản:** Chỉ precache app shell tĩnh (HTML shell, CSS, JS tĩnh, icon, trang offline thông báo). **Cấm tuyệt đối** cache `/api/*`, `/admin/*`, audio, transcript, dữ liệu tài khoản hay signed URL.
- **Mất mạng hoàn toàn (`navigator.onLine === false`):**
  - Không gọi API AI; hiển thị banner “Đang ngoại tuyến”.
  - Nếu người dùng đang có bản nháp câu chữ hoặc biểu mẫu nhập tay chưa gửi → lưu tạm vào **IndexedDB** kèm `request_id` (UUID), `created_at` và `expires_at` (**TTL tối đa 24 giờ**). Mặc định **không lưu audio Blob** lâu dài; nếu có giữ tạm audio để gửi lại thì xóa ngay sau khi gửi thành công, khi hết TTL hoặc khi người dùng xóa thủ công.
  - Khi mạng trở lại: hiển thị trạng thái “Chưa đồng bộ”; **không tự động gửi hàng loạt** — người dùng bấm “Gửi lại” (giữ nguyên `request_id`) hoặc “Xóa”.

---

## 4. Đặc tả Pipeline AI và Quy tắc nghiệp vụ xác định

### 4.1. Máy trạng thái luồng nhập AI (State Machine)

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> recording: Nhấn ghi âm
    idle --> extracting: Nhập câu chữ dự phòng (có mạng)
    recording --> uploading: Dừng ghi & đạt validate client
    recording --> idle: Hủy / Lỗi micro
    uploading --> transcribing: Upload HTTPS & pass validate server
    uploading --> failed: Lỗi mạng / MIME / >2MB
    transcribing --> extracting: Nhận transcript không rỗng
    transcribing --> failed: Lỗi STT / Transcript rỗng / Hết quota
    extracting --> ready_for_review: outcome = extract (đủ thông tin, kể cả có cảnh báo)
    extracting --> needs_clarification: outcome = clarify (thiếu/mơ hồ)
    extracting --> rejected: outcome = reject (nhiều giao dịch / OOS)
    extracting --> failed: Lỗi JSON sau retry / Timeout / Hết quota
    needs_clarification --> ready_for_review: Người dùng bổ sung/chọn thông tin
    ready_for_review --> confirmed: Người dùng bấm Xác nhận (idempotent request_id)
    failed --> extracting: Chuyển sang ô nhập câu chữ dự phòng
    confirmed --> [*]
```

- **Bất biến `INV-01`:** Không có chuyển trạng thái nào đi thẳng từ `extracting` sang `confirmed`. Mọi giao dịch chỉ ghi vào bảng `transactions` sau thao tác bấm “Xác nhận” của người dùng.

### 4.2. Interface Provider Adapter (`D-07`)

```typescript
export interface STTInput {
  audioBuffer: Buffer;
  mimeType: string; // đã xác minh bằng magic bytes
  language: 'vi';
  requestId: string;
}

export interface STTResult {
  transcript: string;
  provider: string;
  modelId: string;
  latencyMs: number;
  usageUnits?: number; // Neurons ước tính/trả về nếu có
}

export interface STTProvider {
  readonly name: string;
  transcribe(input: STTInput): Promise<STTResult>;
}

export interface ExtractionInput {
  transcript: string;
  allowedCategories: Array<{ id: string; name: string; type: 'expense' | 'income' }>;
  promptVersion: string;
  schemaVersion: string;
  requestId: string;
}

export interface RawLLMExtraction {
  outcome: 'extract' | 'clarify' | 'reject';
  reason_code:
    | 'OK'
    | 'MISSING_AMOUNT'
    | 'MISSING_TYPE'
    | 'AMBIGUOUS_SLANG'
    | 'AMBIGUOUS_DATE'
    | 'MULTIPLE_TRANSACTIONS'
    | 'NOT_A_TRANSACTION'
    | 'UNINTELLIGIBLE';
  transaction_type: 'expense' | 'income' | null;
  amount_raw: string | null;       // cụm từ chỉ tiền gốc trong câu, vd: "bốn lăm ngàn", "2 xị"
  amount_vnd: number | null;       // gợi ý số nguyên từ LLM (server sẽ kiểm chứng lại bằng bộ chuẩn hóa)
  date_expression: string | null;  // vd: "hôm nay", "hôm qua", "hôm kia", "tuần rồi", "15/12", null
  category_name: string | null;    // phải nằm trong whitelist
  merchant: string | null;         // tên cửa hàng/địa điểm nếu có, vd: "Highlands", "Grab"
  keyword: string | null;          // từ khóa mặt hàng/dịch vụ, vd: "phở", "đổ xăng"
  note: string | null;             // mô tả ngắn gọn giao dịch
  clarification_question: string | null; // câu hỏi gợi ý khi outcome = 'clarify'
  suggested_transcript?: string | null;  // gợi ý khôi phục lỗi âm vị/thanh điệu STT ("Ý bạn là: ...")
}

export interface ExtractionResult {
  raw: RawLLMExtraction;
  provider: string;
  modelId: string;
  latencyMs: number;
  retryCount: number;
  usageTokens?: { input?: number; output?: number };
}

export interface ExtractionProvider {
  readonly name: string;
  extract(input: ExtractionInput): Promise<ExtractionResult>;
}
```

### 4.3. Chính sách gọi Cloudflare Workers AI Free (`P-01`, `P-02`) và Tối ưu độ trễ (`< 5s`)
- **STT (`P-01`):** Gọi Cloudflare Workers AI Whisper (`@cf/openai/whisper-large-v3-turbo`, đã khóa tại Gate 1), truyền `language: "vi"`, `vad_filter: true` và `initial_prompt` gọn từ vựng chi tiêu 3 miền.
- **LLM (`P-02`):** Gọi `@cf/meta/llama-3.3-70b-instruct-fp8-fast` với `temperature: 0`, `max_tokens: 220`, 4 few-shots tinh gọn và `response_format: { type: "json_schema" }` (`PROMPT_VERSION = v1.1`, `SCHEMA_VERSION = v1.1`).
- **Tối ưu đường găng nối tiếp:** Loại trừ `/api/` khỏi `src/proxy.ts` `matcher` và xác thực JWT nhẹ một lớp qua `getServerUserOnlyContext()` (không gọi thừa RPC `is_admin()` trên các luồng user thường); chạy song song xác thực + đọc body/tải catalog trên `parse-voice`, `parse-text` và `confirm`; đẩy thao tác ghi `ai_logs` (kèm `initial_category_source` và `has_suggestion` trong `usage_meta`, sạch PII theo `INV-07`) ra sau khi trả HTTP response qua `after()` của Next.js.
- **Retry giới hạn:**
  - Nếu JSON trả về sai lược đồ Zod → thử lại tối đa **1 lần** kèm thông báo lỗi schema rút gọn. Nếu vẫn lỗi → trả trạng thái `failed` (`SCHEMA_VALIDATION_FAILED`) và ghi nhận nhóm lỗi kỹ thuật `(d)` trong `ai_logs`.
  - Timeout phía server cho mỗi lời gọi AI: khuyến nghị 15–20 giây/bước (tổng request nằm gọn dưới giới hạn hàm Vercel Hobby).
- **Xử lý hết quota (10.000 Neurons/ngày):** Khi Cloudflare trả HTTP `429` hoặc mã lỗi `3036` → **dừng gọi AI ngay**, trả HTTP `503` với mã lỗi `PROVIDER_QUOTA_EXCEEDED`, hiển thị thông báo rõ ràng trên UI và mở ô nhập câu chữ/nhập tay. Không tự động đổi provider, không tự bật billing.

### 4.4. Bộ quy tắc chuẩn hóa & kiểm tra xác định (Deterministic Business Rules)
Mọi đầu ra từ LLM bắt buộc đi qua `Zod` và tầng quy tắc xác định viết bằng TypeScript thuần (1 nguồn chân lý duy nhất để unit test và chạy ablation B0–B3):

1. **Chuẩn hóa số tiền (`INV-02`):**
   - Chuẩn hóa số viết bằng chữ và viết tắt tiếng Việt: `"bốn lăm ngàn"` → `45000`, `"45k"` → `45000`, `"1 triệu rưỡi"` → `1500000`, `"hai trăm năm mươi nghìn"` → `250000`, dấu chấm/phẩy hàng nghìn (`45.000`).
   - Áp dụng **Lexicon từ lóng có phiên bản (`LEXICON_VERSION = "v1.0"`)** kèm điều kiện ngữ cảnh chi tiêu: ví dụ `"xị"` (`100.000` khi đi kèm số đếm rõ như `"2 xị"` = `200.000`), `"lít"` (`100.000` khi không phải đơn vị xăng/nước — ví dụ `"đổ 2 lít xăng"` là **mơ hồ/đơn vị thể tích**, không suy đoán thành 200.000đ mà chuyển `clarify`!), `"cành"` / `"k"` (`1.000`), `"củ"` / `"chai"` (`1.000.000` khi không phải đơn vị vật chứa như `"mua 2 chai nước"`).
   - Nếu phát hiện từ lóng mơ hồ hoặc mâu thuẫn giữa `amount_raw` và `amount_vnd` của LLM → chuyển `outcome = 'clarify'`, `reason_code = 'AMBIGUOUS_SLANG'` hoặc ưu tiên giá trị chuẩn hóa xác định và gắn cờ cảnh báo cho người dùng xác nhận.
   - Bắt buộc số nguyên dương `> 0`. Nếu ngoài ngưỡng tham chiếu **1.000 – 10.000.000 VND** → vẫn cho tạo bản nháp nhưng đính kèm `warnings: ["AMOUNT_OUT_OF_REFERENCE_RANGE"]`, **không âm thầm xóa**.
2. **Chuẩn hóa thời gian (`INV-03`):**
   - LLM **không** tự tính ngày tuyệt đối từ cụm tương đối. Server nhận `date_expression` + `captured_at` (thời điểm ghi nhận chuẩn UTC chuyển sang `Asia/Ho_Chi_Minh`, UTC+7):
     - `"hôm nay"` / `"sáng nay"` / `"trưa nay"` / `"tối nay"` / không nêu ngày (tùy quy tắc: mặc định `hôm nay` nếu câu khẳng định hành động vừa diễn ra hay chỉ khi có từ chỉ thời điểm — quy định rõ trong `date-rules.ts` và tài liệu gán nhãn!).
     - `"hôm qua"` → `captured_date - 1 ngày`.
     - `"hôm kia"` → `captured_date - 2 ngày`.
     - Ngày cụ thể (`"ngày 15/12"`, `"15 tháng 12"`) → kiểm tra hợp lệ lịch dương.
     - Cụm khoảng thời gian mơ hồ (`"tuần rồi"`, `"tháng trước"`, `"hôm bữa"`, `"mới đây"`) → **không tự đoán ngày cụ thể**: trả `transaction_date = null`, `date_status = 'unknown'`, gắn cảnh báo `warnings: ["DATE_UNKNOWN"]` (hoặc hỏi làm rõ nếu cấu hình yêu cầu).
   - **Ngày tương lai** (`transaction_date > today_vn`) → chặn và gắn lỗi/yêu cầu sửa (`FUTURE_DATE_BLOCKED`).
3. **Phân loại danh mục & Mapping (`D-10`):**
   - Mọi danh mục đề xuất phải thuộc **whitelist** (danh mục mặc định hệ thống + danh mục riêng của user cùng loại `expense`/`income`).
   - Đối chiếu bảng `category_mappings` trên `transcript`, `merchant`, `keyword` theo thứ tự xác định:
     1. Khớp `match_type = 'merchant'` trước `match_type = 'keyword'`.
     2. Khớp theo **ranh giới từ tiếng Việt** (tách token/word boundary có hỗ trợ ký tự tiếng Việt có dấu, không dùng substring thô như `"xe"` khớp vào `"xem"`).
     3. Nếu có **≥ 2 mapping cùng độ ưu tiên trỏ tới các danh mục khác nhau** → gắn cờ `mapping_conflict = true`, trả kèm danh sách `conflict_candidates` để người dùng tự chọn; không tự chọn ngẫu nhiên.
     4. Ghi rõ `category_source`: `'merchant_mapping' | 'keyword_mapping' | 'llm_suggestion' | 'fallback_other' | 'user_override'`.
     5. Mapping **tuyệt đối không thay đổi** `amount_vnd`, `transaction_date` hay `transaction_type`.
4. **Quy tắc kiểm soát `clarify` và `reject` (`D-09`) & Khôi phục âm vị `"Ý bạn là: ..."`:**
   - Phát hiện **nhiều giao dịch tách biệt trong một câu** (ví dụ: *“Sáng ăn phở 45k, trưa uống trà sữa 35k”*) → `outcome = 'reject'`, `reason_code = 'MULTIPLE_TRANSACTIONS'`, hướng dẫn người dùng nói lại từng giao dịch một (mua nhiều món chung một tổng tiền tại một nơi vẫn là 1 giao dịch hợp lệ).
   - Câu không liên quan giao dịch, lời chào, câu hỏi báo cáo hoặc câu lệnh điều khiển ứng dụng (*“Xóa giúp tôi giao dịch ăn phở hồi sáng đi”*) → `outcome = 'reject'`, `reason_code = 'NOT_A_TRANSACTION'`.
   - Câu giao dịch đơn ngắn thiếu số tiền (*“Đổ xăng”*, *“Ăn phở”*) hoặc không rõ loại thu/chi → `outcome = 'clarify'`, trạng thái `needs_clarification`, giữ sẵn danh mục (`Di chuyển` / `Ăn uống`) và ghi chú để người dùng chạm chọn nhanh 1 chip mệnh giá (`20k..500k`).
   - **Khôi phục âm vị/thanh điệu có kiểm chứng (`phonetic-restorer.ts`):** Kết hợp từ điển ngữ cảnh Layer 1 (`0ms`) và `suggested_transcript` từ LLM Layer 2, kiểm soát qua bộ lọc tất định `filterTranscriptSuggestion` với 4 cổng an toàn: (i) khác biệt thực sự; (ii) tôn trọng phương ngữ Bắc - Trung - Nam & khẩu ngữ hợp lệ (`bữa ni`, `hôm tê`, `bữa kia`, `sáng giờ`, `ngàn`, `bạc`, `chục`, `dĩa`, `hớt tóc`, `gởi xe`, `múc/quất/đá`... không bị coi là lỗi và được bảo toàn trong câu pha trộn); (iii) **Hallucination Guard (`INV-02`)** cấm tuyệt đối tự bịa thêm số tiền khi câu gốc không có số/lượng từ; (iv) giới hạn khoảng cách chỉnh sửa âm tiết và ký tự. Khi có gợi ý hợp lệ, server điền sẵn bản nháp đã khôi phục kèm đối tượng `rawAlternative` (và `suggestedAlternative` ở nhánh `rejected`) để người dùng chuyển qua lại `0ms` trên RAM giữa câu đã sửa và câu gốc, đồng thời giữ nguyên `transcript` thô cho đánh giá WER/CER (`INV-10`).

---

## 5. Đặc tả chức năng ứng dụng (Gọn nhẹ, Đủ dùng)

### 5.1. Nhóm 1 — Quản lý giao dịch
- Danh sách giao dịch theo tháng (mặc định tháng hiện tại theo `Asia/Ho_Chi_Minh`), có tab/khối riêng cho **“Chưa xác định ngày”** (`date_status = 'unknown'`).
- Bộ lọc gọn: tháng/năm, loại (`all | expense | income`), danh mục, trạng thái ngày (`all | exact | unknown`).
- Ô tìm kiếm theo ghi chú (`note`).
- Biểu mẫu nhập tay, sửa và xóa giao dịch (có xác nhận xóa).

### 5.2. Nhóm 2 — Nhập giao dịch bằng AI (Màn hình chính ưu tiên)
- Nút ghi âm lớn thao tác 1 tay (giữ hoặc chạm bắt đầu/dừng), bộ đếm giây (3–7s), chỉ báo trạng thái tường minh (`uploading → transcribing → extracting → ...`).
- Nút chuyển nhanh sang **“Nhập câu chữ”** ngay trên màn hình nhập (dùng khi môi trường ồn, micro bị từ chối, STT lỗi hoặc hết quota).
- Màn hình **Bản nháp (`ready_for_review`)**: điền sẵn ngay từ câu đã khôi phục (nếu có lỗi âm vị STT) kèm thanh **“Ý bạn là: ...”** cho phép chuyển `0ms` về bản nháp câu gốc (`rawAlternative`) mà không cần gọi lại API; từng trường có thể chỉnh sửa nhanh (loại thu/chi, số tiền VND, danh mục — hiện badge cảnh báo nếu có `mapping_conflict`, ngày / nút chọn “Chưa xác định ngày”, ghi chú), banner cảnh báo nếu tiền ngoài ngưỡng tham chiếu, nút **“Xác nhận lưu”** (disable khi đang submit + gửi kèm `request_id` idempotent).
- Màn hình **Cần làm rõ (`needs_clarification`)**: mở thẳng trên cùng biểu mẫu bản nháp với danh mục và ghi chú đã điền sẵn (ví dụ nói *“Đổ xăng”* → điền sẵn `Di chuyển` + `Đổ xăng`), tự focus ô số tiền và hiển thị dãy chip mệnh giá nhanh (`20k`, `30k`, `50k`, `100k`, `200k`, `500k`) để 1 chạm hoàn tất trước khi bấm xác nhận lưu.
- Màn hình **Từ chối (`rejected`)**: giải thích ngắn gọn (ví dụ “Phát hiện nhiều giao dịch trong một câu”) và nút ghi âm lại / nhập tay.

### 5.3. Nhóm 3 — Danh mục, Mapping và Ngân sách
- Danh sách danh mục mặc định (chỉ đọc với user) + cho phép user thêm/sửa/xóa danh mục cá nhân.
- Quản lý quy tắc ánh xạ `category_mappings` (xem quy tắc mặc định + thêm/xóa quy tắc cá nhân theo `merchant` hoặc `keyword`).
- Thiết lập hạn mức ngân sách theo danh mục/tháng (VND nguyên dương).
- Thanh tiến độ & cảnh báo màu: **≥ 80% (Cảnh báo sắp vượt)** và **≥ 100% (Đã vượt ngân sách)**. Chỉ cộng tổng các giao dịch `transaction_type = 'expense'`, đã xác nhận và `date_status = 'exact'` trong đúng tháng đó.

### 5.4. Nhóm 4 — Thống kê và Xuất CSV
- Thẻ tổng quan tháng: Tổng thu, Tổng chi, Chênh lệch (chỉ tính giao dịch `date_status = 'exact'`); ghi chú riêng số lượng/tổng tiền các giao dịch `date_status = 'unknown'` (không cộng vào tổng tháng).
- 2 biểu đồ gọn nhẹ: chi tiêu theo danh mục (bar/donut) và xu hướng thu/chi theo ngày/tháng.
- Nút **Xuất CSV**: tải về file `.csv` có **UTF-8 BOM (`\uFEFF`)**, chỉ chứa dữ liệu của user hiện tại, escape ký tự công thức đầu ô (`=`, `+`, `-`, `@`, `\t`, `\r` → thêm tiền tố `'`) chống formula injection (`D-14`).

### 5.5. Trang Quản trị PC tối giản (`/admin`)
- Bảo vệ 2 lớp: middleware/proxy điều hướng + bắt buộc kiểm tra `is_admin()` ở mọi Server Component và Route Handler `/api/admin/*` (trả `403 FORBIDDEN` cho user thường).
- 4 màn hình gọn:
  1. **Người dùng & Vai trò:** danh sách tài khoản, tạo tài khoản demo/user bằng Supabase Admin API (`email_confirm: true`), gán/thu hồi vai trò `admin` trong `user_roles`.
  2. **Danh mục mặc định:** CRUD danh mục hệ thống (`user_id IS NULL`).
  3. **Quy tắc Mapping & Cờ xung đột:** xem/quản lý mapping mặc định và danh sách ca từng phát sinh cờ xung đột.
  4. **Nhật ký AI (`ai_logs`) & Lỗi:** bảng tra cứu/lọc theo trạng thái, `reason_code`, nhóm kết quả `(a)/(b)/(c)/(d)`, latency p50/p95, số lần sửa trường (`edited_fields`) — **không có cột audio, transcript hay PII**.

---

## 6. Thiết kế Cơ sở dữ liệu (Supabase PostgreSQL + RLS)

Mọi thay đổi lược đồ phải quản lý qua thư mục `supabase/migrations/*.sql`.

### 6.1. Các bảng nghiệp vụ chính (schema `public`)

```sql
-- 1. Vai trò quản trị (tách khỏi user metadata)
CREATE TABLE public.user_roles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hàm kiểm tra quyền admin dùng trong RLS và RPC/Route Handler
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
$$;

-- 2. Danh mục (mặc định có user_id IS NULL; cá nhân có user_id = auth.uid())
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT categories_default_owner_chk CHECK (
    (is_default = true AND user_id IS NULL) OR
    (is_default = false AND user_id IS NOT NULL)
  )
);

-- 3. Giao dịch (chỉ ghi sau khi người dùng xác nhận)
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('expense', 'income')),
  amount_vnd BIGINT NOT NULL CHECK (amount_vnd > 0),
  category_id UUID NOT NULL REFERENCES public.categories(id),
  transaction_date DATE NULL,
  date_status TEXT NOT NULL CHECK (date_status IN ('exact', 'unknown')),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  input_source TEXT NOT NULL CHECK (input_source IN ('voice_ai', 'text_ai', 'manual')),
  category_source TEXT NOT NULL CHECK (
    category_source IN ('merchant_mapping', 'keyword_mapping', 'llm_suggestion', 'fallback_other', 'user_override', 'manual')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT transactions_date_consistency_chk CHECK (
    (date_status = 'exact' AND transaction_date IS NOT NULL) OR
    (date_status = 'unknown' AND transaction_date IS NULL)
  ),
  CONSTRAINT transactions_idempotency_uniq UNIQUE (user_id, request_id)
);

-- 4. Bảng ánh xạ danh mục (merchant ưu tiên trước keyword)
CREATE TABLE public.category_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  match_type TEXT NOT NULL CHECK (match_type IN ('merchant', 'keyword')),
  pattern TEXT NOT NULL CHECK (char_length(trim(pattern)) BETWEEN 1 AND 80),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT mappings_default_owner_chk CHECK (
    (is_default = true AND user_id IS NULL) OR
    (is_default = false AND user_id IS NOT NULL)
  )
);

-- 5. Ngân sách theo danh mục / tháng (YYYY-MM)
CREATE TABLE public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL CHECK (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  limit_vnd BIGINT NOT NULL CHECK (limit_vnd > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT budgets_user_cat_month_uniq UNIQUE (user_id, category_id, month_key)
);

-- 6. Nhật ký AI (KHÔNG chứa audio, transcript, email, PII, signed URL, API key)
CREATE TABLE public.ai_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  input_mode TEXT NOT NULL CHECK (input_mode IN ('voice', 'text')),
  stt_provider TEXT NULL,
  stt_model TEXT NULL,
  llm_provider TEXT NULL,
  llm_model TEXT NULL,
  prompt_version TEXT NOT NULL,
  schema_version TEXT NOT NULL,
  lexicon_version TEXT NOT NULL,
  pipeline_status TEXT NOT NULL CHECK (
    pipeline_status IN ('ready_for_review', 'needs_clarification', 'rejected', 'failed', 'confirmed')
  ),
  outcome TEXT NULL CHECK (outcome IN ('extract', 'clarify', 'reject')),
  reason_code TEXT NULL,
  error_code TEXT NULL,
  eval_group TEXT NULL CHECK (eval_group IN ('a_correct', 'b_safe_clarify_reject', 'c_wrong_extract', 'd_tech_error')),
  mapping_conflict BOOLEAN NOT NULL DEFAULT false,
  category_source TEXT NULL,
  edited_fields TEXT[] NOT NULL DEFAULT '{}',
  stt_latency_ms INTEGER NULL CHECK (stt_latency_ms >= 0),
  llm_latency_ms INTEGER NULL CHECK (llm_latency_ms >= 0),
  total_latency_ms INTEGER NOT NULL CHECK (total_latency_ms >= 0),
  usage_meta JSONB NULL, -- chỉ lưu số liệu token/neurons ước tính nếu provider trả về
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 6.2. Chỉ mục (Indexes) tối thiểu
- `transactions (user_id, transaction_date DESC)`
- `transactions (user_id, date_status, transaction_type)`
- `transactions (user_id, category_id)`
- `budgets (user_id, month_key)`
- `category_mappings (user_id, match_type)`
- `ai_logs (created_at DESC)`, `ai_logs (user_id, request_id)`

### 6.3. Chính sách Row Level Security (RLS) bắt buộc (`INV-05`, `INV-06`)
- Bật `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` cho **tất cả 6 bảng** trên.
- `transactions`, `budgets`: user chỉ `SELECT/INSERT/UPDATE/DELETE` dòng có `user_id = auth.uid()`. **Admin không có policy đọc `transactions` của người dùng khác.**
- `categories`, `category_mappings`: user đọc được dòng mặc định (`is_default = true`) và CRUD dòng của chính mình (`user_id = auth.uid()`); admin được CRUD dòng mặc định (`is_default = true AND public.is_admin()`).
- `ai_logs`: user chỉ đọc/tạo/cập nhật log của chính mình (hoặc ghi qua server với `user_id = auth.uid()`); admin có policy `SELECT` để theo dõi vận hành & lỗi kỹ thuật.
- `user_roles`: user chỉ đọc được dòng của chính mình; chỉ admin/service-role sau xác thực `is_admin()` mới được cập nhật vai trò.

### 6.4. Tách biệt dữ liệu nghiên cứu (schema `research` + bucket `research-audio`)
- Tách riêng hoàn toàn khỏi bảng nghiệp vụ `public.*`:
  - `research.participants`: `participant_code` (giả danh), `withdrawal_code_hash` (băm để đối chiếu rút dữ liệu, không lưu họ tên/email/SĐT), `consent_service_accepted`, `consent_research_accepted`, `accent_region_self_reported`, `age_18_confirmed`, `withdrawn_at`.
  - `research.clips`: `clip_code`, `participant_code`, `split` (`dev | test | oos`), `difficulty` (`clear | natural | hard`), `device_info`, `os_info`, `browser_info`, `actual_mime`, `duration_ms`, `size_bytes`, `storage_path` (NULL nếu chỉ đồng ý A và đã xóa audio), `gold_transcript`, nhãn vàng chuẩn hóa, `deleted_at`.
- Hai bucket Supabase Storage **private**: `app-audio` (xóa ngay sau khi có transcript, tối đa 7 ngày) và `research-audio` (chỉ giữ khi đồng ý B, xóa trong vòng 30 ngày sau buổi bảo vệ); mọi truy cập dùng signed URL ≤ 5 phút, không ghi log.

---

## 7. API Contract (Next.js App Router Route Handlers)

### 7.1. Nguyên tắc chung
- Mọi endpoint `/api/*` (trừ `/api/health` và `/api/research/*` dùng phiên ẩn danh hợp lệ) phải xác thực phiên người dùng bằng Supabase SSR (`getClaims()` / `getUser()` theo khuyến nghị phiên bản đã khóa).
- Chuẩn phản hồi lỗi thống nhất (fail-closed, không lộ stack trace):

```json
{
  "ok": false,
  "error": {
    "code": "PROVIDER_QUOTA_EXCEEDED",
    "message": "Hệ thống AI tạm hết hạn mức miễn phí hôm nay. Bạn có thể nhập câu chữ hoặc nhập tay giao dịch.",
    "retryable": false,
    "request_id": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### 7.2. Danh sách Endpoints

| Method & Path | Quyền | Đầu vào chính | Đầu ra / Hành vi |
|---|---|---|---|
| `POST /api/ai/parse-voice` | User | `multipart/form-data`: `audio` (File ≤ 2 MB), `request_id` (UUID), `captured_at` (ISO 8601), `client_mime`, `client_duration_ms` | Kiểm tra magic bytes/size/duration (song song tải catalog) → gọi `STTProvider` → gọi `ExtractionProvider` → chạy Zod + Rules + Mapping + Phonetic Restorer → trả `{ ok: true, data: { status, outcome, reasonCode, transcript, suggestedTranscript, rawAlternative, draft, warnings, mappingConflict, conflictCandidates, clarificationQuestion, meta } }` và ghi `ai_logs` hậu cảnh qua `after()` (sạch PII). |
| `POST /api/ai/parse-text` | User | JSON `{ text, request_id, captured_at }` | Nhánh nhập câu chữ dự phòng (bỏ qua STT) → gọi `ExtractionProvider` → Zod + Rules + Mapping → ghi `ai_logs` → trả cùng format bản nháp như `parse-voice`. |
| `POST /api/transactions/confirm` | User | JSON `{ request_id, transaction_type, amount_vnd, category_id, transaction_date, date_status, note, input_source, category_source, edited_fields }` | **Idempotent** theo `(user_id, request_id)`: nếu đã tồn tại trả `200` cùng bản ghi đã lưu (không tạo trùng); kiểm tra whitelist `category_id`, chặn ngày tương lai; cập nhật `edited_fields` + trạng thái `confirmed` vào `ai_logs`. |
| `GET /api/transactions` | User | Query: `month`, `type`, `category_id`, `date_status`, `q` | Trả danh sách giao dịch của user hiện tại (qua RLS). |
| `PATCH / DELETE /api/transactions/[id]` | User | JSON cập nhật hoặc xóa theo `id` | Kiểm tra sở hữu qua RLS + validate Zod. |
| `GET / POST / PATCH / DELETE /api/categories` | User | Danh mục mặc định + cá nhân | User chỉ sửa/xóa danh mục cá nhân của mình. |
| `GET / POST / DELETE /api/mappings` | User | Quy tắc `merchant` / `keyword` | User xem mặc định + CRUD quy tắc cá nhân. |
| `GET / PUT / DELETE /api/budgets` | User | `month_key`, `category_id`, `limit_vnd` | Trả kèm `spent_vnd`, `percent`, `alert_level` (`ok | warning_80 | exceeded_100`) chỉ tính chi đã xác nhận `date_status = 'exact'`. |
| `GET /api/reports/summary` | User | Query: `month` (`YYYY-MM`) | Tổng thu/chi/chênh lệch (`exact`), phân bổ theo danh mục/thời gian, và tổng riêng giao dịch `unknown`. |
| `GET /api/reports/export-csv` | User | Query: `month` (tùy chọn) | Trả `text/csv; charset=utf-8` có UTF-8 BOM + chống formula injection, chỉ gồm giao dịch của user hiện tại. |
| `GET / POST / PATCH /api/admin/*` | **Admin (`is_admin()`)** | `/users`, `/categories`, `/mappings`, `/ai-logs` | Mọi request từ tài khoản thường trả ngay `403 FORBIDDEN`. Không có endpoint xem `transactions` của người dùng. |
| `POST /api/research/submit` & `POST /api/research/withdraw` | Anonymous Session (`/research`) | Gửi clip + consent A/B hoặc yêu cầu rút dữ liệu theo `withdrawal_code` | Chỉ kích hoạt sau khi GVHD duyệt `S-03` & `S-04` tại Gate 1. |

### 7.3. Bảng mã lỗi chuẩn hóa

| Mã lỗi (`error.code`) | HTTP | Ngữ cảnh | Hành động khôi phục phía UI |
|---|---|---|---|
| `UNAUTHORIZED` / `FORBIDDEN` | 401 / 403 | Chưa đăng nhập hoặc không đủ quyền admin | Điều hướng đăng nhập / báo không có quyền |
| `AUDIO_EMPTY` / `INVALID_AUDIO_MIME` | 400 | File rỗng hoặc magic bytes không khớp định dạng hỗ trợ | Hướng dẫn ghi lại hoặc chuyển nhập câu chữ |
| `AUDIO_TOO_LARGE` / `AUDIO_DURATION_INVALID` | 413 / 400 | Vượt 2 MB hoặc thời lượng ngoài ngưỡng hợp lệ | Nhắc nói ngắn 3–7 giây hoặc chuyển nhập câu chữ |
| `STT_EMPTY_TRANSCRIPT` / `STT_PROVIDER_ERROR` | 422 / 502 | Không nhận diện được lời nói hoặc lỗi kết nối STT | Gợi ý ghi âm nơi ít ồn hoặc chuyển nhập câu chữ |
| `SCHEMA_VALIDATION_FAILED` | 502 | LLM trả JSON sai lược đồ sau 1 lần retry | Thông báo lỗi kỹ thuật, cho phép thử lại hoặc nhập tay |
| `PROVIDER_QUOTA_EXCEEDED` | 503 | Cloudflare Workers AI hết 10.000 Neurons/ngày (`429/3036`) | Dừng AI, hiển thị thông báo rõ và mở ô nhập tay/câu chữ |
| `FUTURE_DATE_BLOCKED` / `INVALID_CATEGORY` | 400 | Ngày tương lai hoặc danh mục ngoài whitelist | Highlight trường lỗi để người dùng chọn lại |
| `RATE_LIMITED` | 429 | Gửi quá nhiều request liên tiếp | Đợi ngắn và thử lại |

---

## 8. Bảo mật, Quyền riêng tư và Tuân thủ dữ liệu nghiên cứu

1. **Quản lý khóa bí mật:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_SERVICE_ROLE_KEY` chỉ lưu trong biến môi trường server (`.env.local` / Vercel Environment Variables), không mang tiền tố `NEXT_PUBLIC_`, không bao giờ xuất hiện trong client bundle hay response.
2. **Nhật ký an toàn (`INV-07`):** Mọi log ứng dụng và bảng `ai_logs` cấm lưu audio, transcript, PII, token, signed URL.
3. **Giả danh hóa giọng nói:** Dữ liệu nghiên cứu 100 clip dùng mã ngẫu nhiên `participant_code` + `withdrawal_code`, gọi đúng thuật ngữ **giả danh hóa (pseudonymization)**, không tuyên bố ẩn danh vì giọng nói có thể nhận diện cá nhân.
4. **Quy trình rút và xóa dữ liệu (`D-15`, `S-03`):** Thực hiện xóa audio/transcript/nhãn trong tối đa 7 ngày làm việc theo mã rút lui và xóa toàn bộ tập thô trong vòng 30 ngày sau buổi bảo vệ; mọi điều kiện pháp lý phải được GVHD xác nhận trước khi mở thu thập chính thức.
