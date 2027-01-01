# Chương 3. Phân tích và thiết kế hệ thống

## 3.1. Phân tích yêu cầu hệ thống

Các yêu cầu của hệ thống Ví Thông Minh được xác định xoay quanh định hướng AI cốt lõi sâu và chức năng quản lý thu chi đủ dùng, đồng thời tuân thủ chặt ràng buộc chi phí 0 VNĐ/tháng. Bảng 3.1 tổng hợp các nhóm yêu cầu chức năng chính của ứng dụng.

| Mã nhóm | Nhóm chức năng | Mô tả yêu cầu chính | Ràng buộc hoàn thành |
|---|---|---|---|
| `FR-01` | Xác thực và PWA | Đăng nhập bằng email và mật khẩu, cài đặt lên màn hình chính (Android Chrome, hướng dẫn Safari iOS), trang ngoại tuyến | Không dùng SMS OTP hay SMTP trả phí; Service Worker chỉ cache app shell tĩnh |
| `FR-02` | Nhập giao dịch bằng AI | Ghi âm 3 đến 7 giây hoặc nhập câu chữ dự phòng; tạo bản nháp qua STT, LLM JSON Schema và quy tắc xác định; người dùng sửa và xác nhận mới lưu | Không tạo dòng giao dịch trước xác nhận; lưu idempotent theo `request_id`; có `ai_logs` |
| `FR-03` | Ngoại tuyến có kiểm soát | Lưu tạm bản nháp câu chữ trong IndexedDB (TTL tối đa 24 giờ) khi mất Internet; gửi lại thủ công khi có mạng | Không tự gửi hàng loạt khi có mạng lại; giữ nguyên `request_id` |
| `FR-04` | Quản lý giao dịch | Thêm tay, xem, sửa, xóa, lọc (thời gian, danh mục, loại, trạng thái ngày) và tìm kiếm ghi chú | Tách riêng khối giao dịch chưa xác định ngày (`date_status = 'unknown'`) |
| `FR-05` | Danh mục, mapping và ngân sách | Quản lý danh mục whitelist, quy tắc ánh xạ `merchant/keyword` kèm cờ xung đột; ngân sách tháng có cảnh báo 80% và 100% | Ưu tiên `merchant` trước `keyword`; mapping không đổi tiền/ngày; ngân sách chỉ tính chi `exact` |
| `FR-06` | Thống kê và xuất báo cáo | Tổng thu, tổng chi, chênh lệch tháng, 2 biểu đồ cơ bản và xuất CSV | CSV chỉ chứa dữ liệu người dùng hiện tại, có UTF-8 BOM và chống chèn công thức |
| `FR-07` | Quản trị tối giản trên PC | Quản lý tài khoản và vai trò (`user_roles`), danh mục mặc định, rà soát mapping và theo dõi `ai_logs` | Kiểm tra `is_admin()` phía máy chủ; admin không mặc định xem giao dịch cá nhân |
| `FR-08` | Thu thập và khảo sát nghiên cứu | Cổng `/research` kèm đồng thuận A/B và rút dữ liệu; trang `/app/study` ghi log khảo sát đối chứng AB/BA | Tách biệt schema `research`; khóa cổng thu thập cho tới khi GVHD xác nhận |

Bên cạnh yêu cầu chức năng, Bảng 3.2 xác lập các yêu cầu phi chức năng nhằm bảo đảm tính an toàn, khả năng vận hành miễn phí và tính kiểm chứng khoa học.

| Mã | Thuộc tính chất lượng | Chỉ tiêu và ràng buộc thiết kế |
|---|---|---|
| `NFR-01` | Chi phí vận hành | Khóa cứng 0 VNĐ/tháng trên Vercel Hobby, Supabase Free và Cloudflare Workers AI Free (không gắn thẻ thanh toán, không nâng gói) [23], [24], [27], [52] |
| `NFR-02` | Giới hạn âm thanh và payload | Thời lượng mục tiêu 3 đến 7 giây, kích thước tối đa `2 MB` (dưới trần payload `4,5 MB` của Vercel Functions) [14]; kiểm tra hai lớp bằng chữ ký nhị phân magic bytes |
| `NFR-03` | Phân vùng và độ trễ | Triển khai Vercel Functions tại `sin1` và Supabase tại `ap-southeast-1` (Singapore) để giảm độ trễ mạng [15], [16], [17] |
| `NFR-04` | Bảo mật và quyền riêng tư | Bật RLS trên mọi bảng nghiệp vụ [10]; không lộ khóa `service_role` hay API key ra bundle client; `ai_logs` không chứa audio, transcript, email hay signed URL [26] |
| `NFR-05` | Chịu lỗi và suy giảm mềm | Khi chạm hạn mức AI (`429` / mã `3036`), dừng gọi AI, trả `503 PROVIDER_QUOTA_EXCEEDED` và chuyển sang nhập câu chữ hoặc nhập tay; không tự đổi provider |
| `NFR-06` | Tương thích đa nền tảng | Hỗ trợ chính thức Chrome trên Android (có máy thật kiểm thử); thiết kế tương thích Safari trên iOS (chờ kiểm thử mượn máy thật theo `D-03`) |

## 3.2. Kiến trúc tổng thể và bốn biên tin cậy

Hệ thống được triển khai theo mô hình một cơ sở mã Next.js App Router thống nhất phân tách qua bốn biên tin cậy rõ ràng như minh họa tại Hình 3.1: (1) tầng Client PWA chạy trên thiết bị người dùng, (2) tầng API trung gian Vercel Functions đặt tại vùng `sin1`, (3) tầng suy luận AI đồng bộ trên Cloudflare Workers AI Free và (4) tầng dữ liệu Supabase Free đặt tại vùng `ap-southeast-1` (Singapore).

```mermaid
flowchart LR
    subgraph Client["1. Client PWA (HTTPS)"]
        UI["Giao diện Next.js App Router"]
        REC["Ghi âm + Tiền xử lý WAV 16 kHz"]
        SW["Service Worker (Chỉ app shell tĩnh)"]
        IDB["IndexedDB Drafts (TTL <= 24h)"]
    end

    subgraph Server["2. Vercel Functions (sin1, Node 24.x)"]
        PROXY["src/proxy.ts (getClaims SSR)"]
        VAL["Kiểm tra audio (magic bytes, <= 2 MB)"]
        PIPE["AI Orchestrator"]
        RULES["Zod + Quy tắc xác định tiếng Việt"]
    end

    subgraph AI["3. Cloudflare Workers AI Free"]
        STT["STTProvider: Whisper Large v3 Turbo"]
        LLM["ExtractionProvider: Llama 3.3 70B"]
    end

    subgraph Data["4. Supabase Free (ap-southeast-1)"]
        PG["PostgreSQL (public + research) + RLS"]
        ST["Private Storage (app-audio, research-audio)"]
    end

    UI --> REC --> VAL --> PROXY --> PIPE
    UI <--> SW
    UI <--> IDB
    PIPE --> STT --> LLM --> RULES
    RULES -->|extract / clarify / reject| UI
    UI -->|Xác nhận + request_id| PROXY --> PG
    PIPE -->|Metadata sạch PII| PG
    VAL -.->|Chỉ khi có Đồng thuận B| ST
```

Trên biên bảo mật, client không bao giờ gọi trực tiếp Cloudflare Workers AI hay nắm giữ khóa `service_role` của Supabase. Mọi tệp âm thanh được giữ trong bộ nhớ của Vercel Functions để kiểm tra chữ ký nhị phân trước khi chuyển tiếp tới `STTProvider`; riêng `ExtractionProvider` chỉ nhận bản gỡ băng dạng văn bản và danh sách tên danh mục whitelist chứ không nhận âm thanh.

## 3.3. Phân tích tác nhân và mô hình Use Case

Hệ thống có bốn nhóm tác nhân gồm: **Người dùng (`User`)**, **Quản trị viên (`Admin`)**, **Tình nguyện viên nghiên cứu (`Research Participant`)** và hai tác nhân hệ thống ngoài **Cloudflare Workers AI cùng Supabase**. Toàn bộ mô hình ca sử dụng được thiết kế chuẩn UML 2.5 bằng draw.io gồm Hình 3.2 (sơ đồ Use Case tổng quát liệt kê đủ 18 ca sử dụng `UC-01` đến `UC-18` phân nhóm trong 7 gói nghiệp vụ cùng các tác nhân tương tác, lưu tại [hinh_3_2_uc_overview.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_2_uc_overview.drawio)) và Hình 3.3 (sơ đồ phân rã cụm nhập giao dịch bằng AI `UC-03` đến `UC-06`, lưu tại [hinh_3_3_uc_ai_flow.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_3_uc_ai_flow.drawio)). Trên Hình 3.3, hai bước xử lý nội bộ STT và LLM không bị tách thành ca sử dụng độc lập mà được gộp thành ca dùng chung "Phân tích & tạo bản nháp" qua quan hệ `«include»`, kết nối với tác nhân phụ Cloudflare Workers AI; các tình huống có điều kiện gồm phân tích lại transcript (`UC-04`), lưu nháp ngoại tuyến (`UC-06`), hỏi làm rõ/từ chối và chọn danh mục khi xung đột đều được biểu diễn bằng quan hệ `«extend»`. Bảng 3.3 tóm tắt đầy đủ 18 Use Cases của hệ thống.

| Nhóm nghiệp vụ | Danh sách Use Cases | Tác nhân chính | Ghi chú thiết kế |
|---|---|---|---|
| Xác thực và PWA | `UC-01` (Đăng nhập/xuất), `UC-02` (Cài PWA & ngoại tuyến) | User, Admin | Dựa trên cookie SSR và `public/sw.js` chỉ cache app shell |
| Nhập giao dịch bằng AI | `UC-03` (Giọng nói 3 đến 7s), `UC-04` (Câu chữ dự phòng), `UC-05` (Xem, sửa & xác nhận lưu), `UC-06` (Lưu tạm ngoại tuyến) | User | Cụm trọng tâm có đặc tả chi tiết đầy đủ |
| Quản lý giao dịch | `UC-07` (Xem, lọc, tìm kiếm), `UC-08` (Thêm tay, sửa, xóa) | User | Giao dịch `unknown` hiển thị ở khối riêng |
| Danh mục, mapping, ngân sách | `UC-09` (Danh mục cá nhân), `UC-10` (Ánh xạ & cờ xung đột), `UC-11` (Ngân sách 80%/100%) | User, Admin | `UC-10` có đặc tả chi tiết do nối trực tiếp pipeline AI |
| Thống kê và báo cáo | `UC-12` (Tổng quan & biểu đồ tháng), `UC-13` (Xuất CSV an toàn) | User | CSV kèm UTF-8 BOM và escape ký tự công thức |
| Quản trị PC tối giản | `UC-14` (Quản lý user/role), `UC-15` (Danh mục mặc định & mapping), `UC-16` (Nhật ký `ai_logs`) | Admin | Chặn user thường `403 FORBIDDEN` ở máy chủ |
| Nghiên cứu và đánh giá | `UC-17` (Thu thập 100 clip & rút dữ liệu), `UC-18` (Khảo sát AB/BA RQ3) | Participant, User | `UC-17` có đặc tả chi tiết, cô lập ở schema `research` |

Phân tích chi tiết từng luồng sự kiện chính, luồng thay thế, luồng ngoại lệ, tiền điều kiện và hậu điều kiện của sáu Use Case trọng tâm (`UC-03`, `UC-04`, `UC-05`, `UC-06`, `UC-10`, `UC-17`) cùng bảng đặc tả tóm tắt của 12 Use Case còn lại được trình bày trọn bộ trong tài liệu đi kèm [dac_ta_use_case.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/dac_ta_use_case.md).

## 3.4. Thiết kế quy trình AI hai tầng và bộ quy tắc xác định

Để bảo đảm khả năng kiểm soát và tái lập thí nghiệm, luồng xử lý từ lúc người dùng bấm ghi âm đến khi xác nhận lưu được mô hình hóa bằng bốn góc nhìn UML bổ trợ nhau: sơ đồ hoạt động chia làn (Hình 3.4), sơ đồ tuần tự chứng minh bất biến (Hình 3.5), sơ đồ máy trạng thái bản nháp (Hình 3.6) và sơ đồ lớp kiến trúc Adapter (Hình 3.7).

Trước hết, Hình 3.4 trình bày toàn bộ các điểm rẽ nhánh nghiệp vụ giữa bốn làn xử lý gồm Client PWA, Backend Vercel Functions, Cloudflare Workers AI và Supabase PostgreSQL, làm nổi bật đường đi ngoại tuyến, nhánh nhập câu chữ dự phòng và xử lý dừng AI khi chạm hạn mức.

```mermaid
flowchart TD
    subgraph L_Client["Làn Người dùng / PWA"]
        A1["Bắt đầu: Bấm ghi âm hoặc nhập chữ"] --> A2{"Còn kết nối Internet?"}
        A2 -->|Không| A3["Lưu tạm IndexedDB (TTL <= 24h, chưa đồng bộ)"]
        A2 -->|Có| A4{"Chọn chế độ"}
        A4 -->|Giọng nói| A5["Ghi âm 3-7s & xuất WAV 16 kHz <= 2 MB"]
        A4 -->|Câu chữ| A6["Nhập câu mô tả (2-300 ký tự)"]
        A10["Xem, sửa bản nháp & bấm Xác nhận lưu"]
        A11["Hiển thị cảnh báo lỗi & gợi ý nhập chữ / nhập tay"]
    end

    subgraph L_Server["Làn Backend (Vercel Functions)"]
        B1["Xác thực JWT + kiểm tra magic bytes <= 2 MB"]
        B2["Kiểm tra schema Zod (retry <= 1 lần)"]
        B3["Chạy quy tắc tiền, từ lóng, ngày/thứ VN, mapping & ghi chú"]
        B4{"Phân nhánh kết quả"}
        B5["Lưu idempotent theo (user_id, request_id) + cập nhật edited_fields"]
    end

    subgraph L_AI["Làn Cloudflare Workers AI"]
        C1["STT Whisper v3 Turbo (vi, vad_filter, initial_prompt)"]
        C2["LLM Llama 3.3 70B (json_schema v1.0, temp=0)"]
    end

    subgraph L_DB["Làn Supabase PostgreSQL"]
        D1[("Ghi ai_logs (sạch PII)")]
        D2[("INSERT transactions (UNIQUE user_id, request_id)")]
    end

    A5 --> B1
    B1 -->|Không hợp lệ| A11
    B1 -->|Hợp lệ| C1
    A6 --> C2
    C1 -->|Quota 429/503 hoặc lỗi| A11
    C1 -->|transcript| C2
    C2 -->|JSON thô| B2
    B2 -->|Lỗi sau retry| D1
    B2 -->|Hợp lệ| B3 --> B4
    B4 -->|extract hoặc clarify| D1
    B4 -->|reject| A11
    D1 --> A10 --> B5 --> D2
```

Tiếp theo, Hình 3.5 minh họa trình tự thời gian giữa các thành phần nhằm chứng minh hai bất biến then chốt: không có bản ghi giao dịch nào được ghi trước bước xác nhận (`INV-01`), và mọi thao tác nhấn lặp hoặc gửi lại cùng `request_id` đều trả về đúng bản ghi cũ mà không tạo dữ liệu trùng (`INV-04`).

```mermaid
sequenceDiagram
    actor U as "Người dùng (PWA)"
    participant S as "Vercel Functions (sin1)"
    participant STT as "Cloudflare Whisper v3 Turbo"
    participant LLM as "Cloudflare Llama 3.3 70B"
    participant DB as "Supabase PostgreSQL (RLS)"

    U->>S: POST /api/ai/parse-voice (WAV 16 kHz, request_id)
    S->>S: Xác thực JWT (getClaims) & kiểm tra magic bytes <= 2 MB
    S->>STT: audio + language="vi" + vad_filter + initial_prompt
    STT-->>S: transcript
    S->>LLM: prompt v1.0 + json_schema + transcript (temp=0)
    LLM-->>S: JSON trích xuất thô
    S->>S: Zod (retry <= 1) + Money/Date/Weekday/Mapping/Note Rules
    S->>DB: INSERT ai_logs (không audio, không transcript, không PII)
    S-->>U: Bản nháp (ready_for_review | needs_clarification | rejected)
    Note over U,DB: Chưa có dòng nào được tạo trong bảng transactions (INV-01)
    U->>U: Kiểm tra / chỉnh sửa bản nháp
    U->>S: POST /api/transactions/confirm (request_id, edited_fields)
    S->>DB: INSERT transactions (UNIQUE user_id, request_id)
    alt Lần đầu
        DB-->>S: Created (201, idempotentReplay=false)
    else Double click hoặc retry cùng request_id
        DB-->>S: Lỗi 23505 -> đọc dòng cũ (200, idempotentReplay=true)
    end
    S->>DB: UPDATE ai_logs SET edited_fields
    S-->>U: Xác nhận lưu thành công
```

Tại tầng giao diện nhập liệu, mọi chuyển đổi trạng thái phải tường minh để người dùng luôn nắm được tiến trình xử lý và lối khôi phục khi gặp sự cố. Hình 3.6 mô tả máy trạng thái đầy đủ của một bản nháp từ lúc mở micro hoặc lưu tạm ngoại tuyến tới khi hoàn tất lưu trữ.

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> preparing : Bấm ghi âm
    preparing --> recording : Cấp quyền micro thành công
    preparing --> idle : Từ chối quyền hoặc lỗi thiết bị
    recording --> finishing : Dừng tay hoặc đạt giới hạn mềm
    finishing --> uploading : Xuất WAV 16 kHz <= 2 MB
    idle --> offline_queued : Mất mạng (IndexedDB <= 24h)
    offline_queued --> extracting : Có mạng & người dùng bấm gửi
    offline_queued --> idle : Xóa tay hoặc hết hạn TTL
    uploading --> transcribing : Magic bytes hợp lệ
    uploading --> failed : Sai MIME / rỗng / > 2 MB
    transcribing --> extracting : Transcript không rỗng
    transcribing --> failed : Lỗi STT hoặc quota 503
    extracting --> ready_for_review : outcome = extract
    extracting --> needs_clarification : outcome = clarify
    extracting --> rejected : outcome = reject
    extracting --> failed : JSON sai sau retry / timeout
    ready_for_review --> confirming : Bấm Xác nhận lưu
    needs_clarification --> confirming : Bổ sung đủ thông tin & xác nhận
    rejected --> idle : Thử lại câu khác
    failed --> idle : Chuyển nhập câu chữ / nhập tay
    confirming --> saved : Commit thành công / replay
    confirming --> ready_for_review : Lỗi mạng (giữ request_id)
    saved --> [*]
```

Về thiết kế mã nguồn, Hình 3.7 thể hiện kiến trúc tách rời hai giao diện `STTProvider` và `ExtractionProvider` khỏi lớp điều phối `AiOrchestrator` cùng mô-đun quy tắc xác định `DeterministicRulesEngine`, cho phép thay thế nhà cung cấp suy luận hoặc kiểm thử đơn vị độc lập mà không sửa logic nghiệp vụ cốt lõi.

```mermaid
classDiagram
    class STTProvider {
        <<interface>>
        +transcribe(audioBuffer, mimeType, options) SttResult
    }
    class ExtractionProvider {
        <<interface>>
        +extract(transcript, categories, context) RawLLMExtraction
    }
    class CloudflareSTTProvider {
        -accountId: string
        -apiToken: string
        -modelId: string
        +transcribe(audioBuffer, mimeType, options) SttResult
    }
    class CloudflareExtractionProvider {
        -accountId: string
        -apiToken: string
        -modelId: string
        +extract(transcript, categories, context) RawLLMExtraction
    }
    class AiOrchestrator {
        -sttProvider: STTProvider
        -extractionProvider: ExtractionProvider
        +runVoicePipeline(input) PipelineResult
        +runTextPipeline(input) PipelineResult
    }
    class DeterministicRulesEngine {
        +normalizeVietnameseMoney(raw, transcript) MoneyResult
        +normalizeVietnameseDate(expr, capturedAt) DateResult
        +resolveCategory(input) CategoryResult
        +normalizeTransactionNote(note) string
        +applyDeterministicRules(input) EvaluationResult
    }

    STTProvider <|.. CloudflareSTTProvider
    ExtractionProvider <|.. CloudflareExtractionProvider
    AiOrchestrator --> STTProvider : sử dụng
    AiOrchestrator --> ExtractionProvider : sử dụng
    AiOrchestrator --> DeterministicRulesEngine : hậu kiểm sau Zod
```

Bên trong `DeterministicRulesEngine`, năm mô-đun tất định chính được thiết lập thành một nguồn chân lý duy nhất:

1. **Chuẩn hóa số tiền, phương ngữ và từ lóng (`money-normalizer.ts`, `config/lexicon_v1.json`):** Phân tích cấu trúc số tiếng Việt theo hàng trăm, chục, đơn vị và hậu tố chuẩn lẫn phương ngữ Bắc - Trung - Nam ("ngàn", "nghìn", "ca", "bạc", "chục", "chục rưỡi", "hăm", "bốn nhăm", "triệu", "rưỡi", "mốt", "tư", "lăm") cùng năm từ lóng ("cành", "xị", "lít", "củ", "chai") và các biến thể phát âm L2. Nếu từ lóng đi kèm danh từ vật lý dễ nhầm (như "xăng", "nước", "khoai", "2 ca nước", "một chục trứng") hoặc đi kèm lượng từ ước lượng mơ hồ ("vài", "mấy", "cỡ", "tầm", "khoảng"), hệ thống bắt buộc chuyển sang `clarify` với mã `AMBIGUOUS_SLANG` hoặc `MISSING_AMOUNT` kể cả khi LLM lỡ đoán số tiền. Giá trị ngoài ngưỡng `1.000` đến `10.000.000 VND` chỉ gắn cảnh báo, không âm thầm xóa.
2. **Chuẩn hóa thời gian, phương ngữ ngày và thứ trong tuần (`date-normalizer.ts`):** Mọi biểu thức ngày được quy đổi hoàn toàn phía máy chủ theo múi giờ `Asia/Ho_Chi_Minh`. Hệ thống hỗ trợ cụm tương đối xác định và phương ngữ ba miền (`hôm nay`, `bữa ni`, `hôm qua`, `bữa qua`, `qua`, `hồi tối` theo khung giờ trong ngày, `hôm kia`, `hôm tê`), cụm chỉ nêu tháng trùng kỳ hiện tại (`tháng 12`, `tháng mười hai`), ngày tuyệt đối (`dd/mm`, `YYYY-MM-DD`) và đầy đủ thứ trong tuần tiếng Việt (`thứ hai/2/t2` đến `chủ nhật/cn`). Các biểu thức tương lai (`ngày mai`, `ngày mốt`, hoặc thứ chưa tới) bị chặn bởi mã `FUTURE_DATE_BLOCKED`. Khi LLM trả `AMBIGUOUS_DATE` nhưng server đã giải được ngày `exact` hợp lệ cùng đủ tiền và loại giao dịch, tầng quy tắc tự động nâng trạng thái lên `extract` (`ready_for_review`).
3. **Ánh xạ danh mục xác định và khử trùng từ ghép (`category-mapper.ts`):** Ưu tiên khớp `merchant` trước `keyword` bằng biểu thức chính quy hỗ trợ ranh giới từ Unicode tiếng Việt (`(?<![\p{L}\p{N}])`), kết hợp thuật toán bao hàm cụm dài hơn (longest-match subsumption, ví dụ `"nồi cơm điện"` bao hàm `"cơm"`, `"xăng đan"` bao hàm `"xăng"`) để tránh khớp nhầm từ đơn. Khi phát sinh xung đột cùng tầng hoặc liên tầng (như thương hiệu sàn chung đi kèm mặt hàng cụ thể), hệ thống đặt `mappingConflict = true`, tham vấn đề xuất hợp lệ của LLM để chọn ứng viên mặc định hợp lý thay vì phụ thuộc thứ tự chèn SQL và hiển thị đầy đủ ứng viên cho người dùng chọn; mapping tuyệt đối không sửa số tiền hay ngày giao dịch.
4. **Chuẩn hóa ghi chú (`note-normalizer.ts`):** Chuyển các động từ khẩu ngữ ở đầu cụm ghi chú (ví dụ `"Đá phở"` thành `"Ăn phở"`, `"Quất ly cafe"` thành `"Uống cà phê"`) nhưng bảo vệ các cụm tiếng Việt chuẩn không phải tiếng lóng (ví dụ `"Uống trà đá"`, `"Đá banh với bạn"`).
5. **Khôi phục lỗi âm vị và thanh điệu STT có kiểm chứng (`phonetic-restorer.ts`):** Kết hợp bộ quy tắc ngữ cảnh không độ trễ (`0 ms`) với trường `suggested_transcript` từ LLM để sửa các lỗi STT vô nghĩa (ví dụ `"Qua ăn cơm sượng hệt hai mưới nghìn"` thành `"Qua ăn cơm sườn hết hai mươi nghìn"`, hoặc `"Đồ săng"` thành `"Đổ xăng"`). Mọi gợi ý bắt buộc qua bốn cổng an toàn gồm kiểm tra khác biệt thực sự, bảo toàn phương ngữ Bắc - Trung - Nam hợp lệ (không gợi ý dịch `"bữa ni"`, `"hôm tê"`, `"ngàn"`, `"bạc"`, `"hớt tóc"`, `"gởi xe"`), chặn tuyệt đối ảo giác bịa số tiền (`INV-02`) và giới hạn khoảng cách chỉnh sửa âm vị. Bản gỡ băng thô `transcript` luôn được giữ nguyên phục vụ chấm WER/CER (`INV-10`), đồng thời máy chủ dựng sẵn đối tượng `rawAlternative` giúp giao diện chuyển qua lại `0 ms` giữa bản đã sửa và bản gốc.

## 3.5. Thiết kế cơ sở dữ liệu vật lý và bảo mật RLS

Lược đồ cơ sở dữ liệu được tách thành hai không gian tên (schema) độc lập: schema `public` phục vụ ứng dụng nghiệp vụ (6 bảng qua migrations `0001` đến `0003`) và schema `research` cô lập toàn bộ dữ liệu thực nghiệm cùng khảo sát người dùng (5 bảng qua migrations `0001` và `0004`). Hình 3.8 trình bày các bảng cốt lõi, khóa chính, khóa ngoại và các ràng buộc quan trọng giữa chúng (danh sách đầy đủ từng cột được lưu trong các tệp migration và phần phụ lục).

```mermaid
erDiagram
    PUBLIC_USER_ROLES {
        uuid user_id PK
        text role "user | admin"
        timestamptz created_at
    }
    PUBLIC_CATEGORIES {
        uuid id PK
        uuid user_id "NULL nếu mặc định"
        text name
        text type "expense | income"
        boolean is_default
    }
    PUBLIC_CATEGORY_MAPPINGS {
        uuid id PK
        uuid user_id "NULL nếu mặc định"
        text match_type "merchant | keyword"
        text pattern
        uuid category_id FK
        boolean is_default
    }
    PUBLIC_TRANSACTIONS {
        uuid id PK
        uuid user_id "UNIQUE cùng request_id"
        uuid request_id
        text transaction_type "expense | income"
        bigint amount_vnd "CHECK > 0"
        uuid category_id FK
        date transaction_date "NULL nếu unknown"
        text date_status "exact | unknown"
        text note
    }
    PUBLIC_BUDGETS {
        uuid id PK
        uuid user_id
        uuid category_id FK
        text month_key "YYYY-MM"
        bigint limit_vnd "CHECK > 0"
    }
    PUBLIC_AI_LOGS {
        uuid id PK
        uuid user_id
        uuid request_id
        text model_id
        text prompt_version
        text schema_version
        text outcome
        text error_code
        text[] edited_fields
        int total_latency_ms
    }
    RESEARCH_PARTICIPANTS {
        text participant_code PK
        text split "dev | test"
        boolean consent_a
        boolean consent_b
        text region_self_report
    }
    RESEARCH_CLIPS {
        uuid id PK
        text participant_code FK
        text storage_path "bucket research-audio"
        text gold_transcript
        text expected_action
        text difficulty
    }
    RESEARCH_WITHDRAWAL_REQUESTS {
        uuid id PK
        text withdrawal_code_hash
        text status "pending | completed"
        timestamptz requested_at
    }
    RESEARCH_USER_STUDY_TRIALS {
        uuid id PK
        text user_code "U-01..U-10"
        text order_group "AB | BA"
        text task_id "T1..T5"
        text method "manual | voice"
        int completion_time_ms
        int action_count
    }
    RESEARCH_USER_STUDY_SURVEYS {
        uuid id PK
        text user_code
        text order_group "AB | BA"
        smallint q1_to_q5 "1..5"
        text open_positive
        text open_improve
    }

    PUBLIC_CATEGORIES ||--o{ PUBLIC_CATEGORY_MAPPINGS : "ánh xạ tới"
    PUBLIC_CATEGORIES ||--o{ PUBLIC_TRANSACTIONS : "phân loại"
    PUBLIC_CATEGORIES ||--o{ PUBLIC_BUDGETS : "đặt hạn mức"
    RESEARCH_PARTICIPANTS ||--o{ RESEARCH_CLIPS : "đóng góp"
```

Bảng 3.4 tổng hợp các ràng buộc toàn vẹn và chính sách phân quyền RLS cưỡng chế trực tiếp tại tầng PostgreSQL cho toàn bộ 11 bảng.

| Schema / Bảng | Ràng buộc toàn vẹn chính | Chính sách RLS và phân quyền |
|---|---|---|
| `public.user_roles` | `role IN ('user', 'admin')` | Chỉ đọc vai trò bản thân hoặc qua `is_admin()`; chặn user thường tự nâng quyền |
| `public.categories` | `type IN ('expense', 'income')` | 12 danh mục mặc định (`user_id IS NULL`) đọc công khai cho user đã đăng nhập; chỉ chủ sở hữu sửa/xóa mục cá nhân |
| `public.category_mappings` | `match_type IN ('merchant', 'keyword')` | Đọc `250` quy tắc mặc định (migrations `0002` và `0006`) cùng quy tắc cá nhân; chỉ `is_admin()` sửa quy tắc mặc định |
| `public.transactions` | `amount_vnd > 0`; `UNIQUE (user_id, request_id)`; `CHECK` nhất quán `date_status` và `transaction_date` | Cô lập tuyệt đối `auth.uid() = user_id`; không có chính sách cấp quyền cho Admin xem giao dịch của người khác |
| `public.budgets` | `limit_vnd > 0`; định dạng `month_key = YYYY-MM` | Cô lập tuyệt đối `auth.uid() = user_id` |
| `public.ai_logs` | Không có cột audio, transcript, email hay signed URL | User chỉ ghi/xem bản ghi của mình; Admin chỉ đọc metadata kỹ thuật phục vụ vận hành |
| `research.*` (5 bảng) | `user_code` theo mẫu `U-01` đến `U-10`, `q1..q5 BETWEEN 1 AND 5`, `order_group IN ('AB', 'BA')` | Bật RLS, chỉ cấp quyền cho `service_role`; `anon` và `authenticated` bị từ chối với mã `42501` |

## 3.6. Thiết kế chi tiết các phân hệ quản lý thu chi, bảo mật phân quyền và cổng thực nghiệm

Bên cạnh quy trình AI cốt lõi, các phân hệ bổ trợ được mô hình hóa riêng nhằm bảo đảm tính nhất quán từ yêu cầu nghiệp vụ đến ràng buộc bảo mật và thực nghiệm.

### 3.6.1. Mô hình ca sử dụng phân hệ quản lý thu chi, quản trị và thực nghiệm

Hình 3.9 phân rã cụm quản lý thu chi, ngân sách và báo cáo (`UC-07` đến `UC-13`) dành riêng cho người dùng cá nhân, thể hiện rõ ba quan hệ mở rộng có điều kiện (`«extend»`) gồm: gắn cờ xung đột mapping trên `UC-10` khi trùng mức ưu tiên, cảnh báo ngưỡng ngân sách 80% và 100% trên `UC-11` khi tổng chi `exact` chạm ngưỡng, và xuất báo cáo CSV (`UC-13`) mở rộng từ xem thống kê tháng (`UC-12`). Tiếp theo, Hình 3.10 tách bạch hai ranh giới phân quyền độc lập gồm phân hệ quản trị PC (`UC-14` đến `UC-16`, bao gồm quyền quản lý danh mục mặc định và rà soát mapping hệ thống tại `UC-15`, xác thực qua `is_admin()`) và phân hệ nghiên cứu đánh giá (`UC-17` và `UC-18`, cô lập trong schema `research` và tương tác với tác nhân hệ thống Supabase).

### 3.6.2. Luồng quy tắc xác định và kiểm soát ngân sách, xuất CSV

Hình 3.11 chi tiết hóa bốn bước tuần tự bên trong `DeterministicRulesEngine`, làm nổi bật hai điểm rẽ an toàn (`MISSING_AMOUNT` / `AMBIGUOUS_SLANG` và `FUTURE_DATE_BLOCKED`), quy tắc nâng `AMBIGUOUS_DATE` khi server đã xác định ngày `exact`, cơ chế gắn cờ `mappingConflict` và bước chuẩn hóa ghi chú khẩu ngữ có bảo vệ từ ghép chuẩn. Song song đó, Hình 3.12 mô tả luồng phân tách giao dịch `date_status = 'unknown'` ra khỏi tổng tháng và cảnh báo ngân sách ba mức (`<80%`, `80-99%`, `>=100%`), nối tiếp với bước xuất CSV chuẩn UTF-8 BOM chống chèn công thức (`D-14`).

### 3.6.3. Xác thực phân quyền SSR/RLS và luồng đồng thuận nghiên cứu

Hình 3.13 chứng minh cơ chế phòng thủ hai lớp qua trình tự tương tác giữa Client, `src/proxy.ts`, Route Handler và Supabase PostgreSQL: lớp RBAC chặn người dùng thường tại `/admin` bằng `HTTP 403` (`INV-06`), còn lớp RLS cưỡng chế `auth.uid() = user_id` ngay tại cơ sở dữ liệu (`INV-05`, kể cả quản trị viên cũng không có chính sách đọc giao dịch của người khác). Cuối cùng, Hình 3.14 đặc tả quy trình thu thập clip nghiên cứu `UC-17` theo quyết định `D-15`, đảm bảo khóa cổng mặc định (`HTTP 503`), tách biệt Đồng thuận A và B, giả danh hóa bằng mã `P-XXXX` / `W-XXXX` và hỗ trợ rút dữ liệu trong vòng 7 ngày làm việc.

## 3.7. Thiết kế hợp đồng API và chuẩn hóa mã lỗi

Hệ thống cung cấp tập Route Handlers RESTful chạy trên Node.js Runtime. Bảng 3.5 liệt kê các nhóm endpoint chính cùng yêu cầu quyền truy cập và vai trò nghiệp vụ.

| Nhóm API / Endpoint | Phương thức | Quyền yêu cầu | Hành vi chính |
|---|---|---|---|
| `/api/health` | `GET` | Công khai | Kiểm tra trạng thái cấu hình Supabase, Admin và Cloudflare (không lộ giá trị khóa) |
| `/api/auth/me` | `GET` | User / Admin | Trả `userId` và cờ `isAdmin` xác thực từ phiên JWT |
| `/api/ai/parse-voice` | `POST` | User | Kiểm tra magic bytes, `<= 2 MB`; gọi STT, LLM, Zod, Rules; ghi `ai_logs` |
| `/api/ai/parse-text` | `POST` | User | Bỏ qua STT, trích xuất từ câu chữ hoặc phân tích lại `transcript` |
| `/api/transactions/confirm` | `POST` | User | Ghi giao dịch idempotent (`201` lần đầu, `200` replay); cập nhật `edited_fields` |
| `/api/transactions`, `/[id]` | `GET/POST/PATCH/DELETE` | User | CRUD giao dịch cá nhân qua RLS |
| `/api/categories`, `/api/mappings` | `GET/POST/PATCH/DELETE` | User | Quản lý danh mục cá nhân và quy tắc ánh xạ |
| `/api/budgets` | `GET/PUT/DELETE` | User | Đặt hạn mức tháng và tính cảnh báo 80% / 100% |
| `/api/reports/summary`, `/export-csv` | `GET` | User | Tổng hợp báo cáo tháng và xuất CSV UTF-8 BOM chống formula injection |
| `/api/admin/*` | `GET/POST/PATCH/DELETE` | Admin (`is_admin()`) | Quản lý user, vai trò, danh mục mặc định, mapping và `ai_logs` |
| `/api/research/*` | `GET/POST` | Cổng khóa `S-03`/`S-04` | Thu thập 100 clip và tiếp nhận yêu cầu rút dữ liệu |
| `/api/study/log` | `POST` | User | Ghi log thực nghiệm `trial` và `survey` vào schema `research` qua `service_role` |

Để giao diện xử lý lỗi nhất quán và hướng dẫn người dùng khôi phục đúng cách, mọi phản hồi lỗi đều dùng cấu trúc JSON chuẩn gồm `{ ok: false, error: { code, message, retryable, requestId? } }`. Bảng 3.6 định nghĩa các mã lỗi trọng tâm của hệ thống.

| Mã lỗi (`code`) | HTTP | Cho phép thử lại | Ý nghĩa và hành động khôi phục trên giao diện |
|---|---|---|---|
| `UNAUTHORIZED` | `401` | Không | Thiếu phiên đăng nhập hoặc JWT hết hạn; điều hướng về `/login` |
| `FORBIDDEN` | `403` | Không | Tài khoản không đủ quyền (ví dụ user thường gọi `/api/admin/*`) |
| `VALIDATION_ERROR` | `400` | Không | Đầu vào sai lược đồ Zod (số tiền không dương, ngày sai, chuỗi vượt giới hạn) |
| `AUDIO_EMPTY` | `400` | Có | Tệp ghi âm rỗng (0 byte); hướng dẫn ghi âm lại |
| `INVALID_AUDIO_MIME` | `400` | Có | Chữ ký nhị phân magic bytes không khớp định dạng âm thanh hợp lệ |
| `AUDIO_TOO_LARGE` | `413` | Có | Tệp vượt `2 MB`; yêu cầu nói ngắn 3 đến 7 giây hoặc chuyển nhập câu chữ |
| `FUTURE_DATE_BLOCKED` | `400` | Không | Ngày giao dịch vượt quá hôm nay theo giờ `Asia/Ho_Chi_Minh` |
| `SCHEMA_VALIDATION_FAILED` | `502` | Có | Phản hồi JSON của LLM không hợp lệ lược đồ sau khi đã thử lại tối đa 1 lần |
| `PROVIDER_QUOTA_EXCEEDED` | `503` | Không | Hết hạn mức miễn phí Cloudflare (`429`/mã `3036`); dừng gọi AI và mở nhập câu chữ |
| `SERVICE_NOT_CONFIGURED` | `503` | Không | Thiếu biến môi trường hoặc cổng `/research` đang khóa chờ xác nhận GVHD |
