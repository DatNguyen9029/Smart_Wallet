# Chương 3. Phân tích và thiết kế hệ thống

## 3.1. Kiến trúc tổng thể

Hệ thống Ví Thông Minh áp dụng kiến trúc một cơ sở mã duy nhất trên Next.js App Router, kết hợp Route Handlers phía máy chủ (Node.js Runtime trên Vercel Functions), cơ sở dữ liệu và lưu trữ Supabase Free (vùng ap-southeast-1 tại Singapore), cùng hai adapter suy luận AI tách biệt trên Cloudflare Workers AI Free.

```mermaid
flowchart LR
    subgraph Client["PWA Client (Android Chrome / Safari iOS / PC Admin)"]
        UI["Giao diện Next.js App Router"]
        REC["Ghi âm + Tiền xử lý WAV 16kHz"]
        SW["Service Worker (Chỉ app shell tĩnh)"]
        IDB["IndexedDB Drafts (TTL <= 24h)"]
    end

    subgraph Server["Vercel Functions (Route Handlers - Node.js)"]
        AUTH["Xác thực phiên & quyền (getClaims + is_admin)"]
        VAL["Kiểm tra audio (magic bytes, <= 2MB)"]
        PIPE["AI Orchestrator"]
        RULES["Zod + Quy tắc xác định tiếng Việt"]
    end

    subgraph AI["Cloudflare Workers AI Free"]
        STT["STTProvider: Whisper Large v3 Turbo"]
        LLM["ExtractionProvider: Llama 3.3 70B"]
    end

    subgraph Data["Supabase Free (ap-southeast-1)"]
        PG["PostgreSQL + RLS + Idempotency"]
        ST["Private Storage (app-audio, research-audio)"]
    end

    UI --> REC --> VAL --> AUTH --> PIPE
    UI <--> IDB
    PIPE --> STT --> LLM --> RULES
    RULES -->|extract / clarify / reject| UI
    UI -->|Xác nhận + request_id| AUTH --> PG
    PIPE -->|Metadata sạch PII| PG
    VAL -.->|Chỉ khi có Đồng thuận B| ST
```

## 3.2. Thiết kế quy trình AI hai tầng và bộ quy tắc xác định

Quy trình xử lý đầu vào giọng nói gồm năm bước tuần tự: (1) kiểm tra hai lớp phía client và server về kích thước (tối đa 2 MB), thời lượng (0,8 đến 10 giây, khuyến nghị 3 đến 7 giây) và chữ ký nhị phân magic bytes (WebM, MP4/M4A, OGG, WAV); (2) chuyển giọng nói thành văn bản qua STTProvider với tham số ngôn ngữ tiếng Việt, vad_filter và initial_prompt; (3) trích xuất JSON có lược đồ qua ExtractionProvider với nhiệt độ 0 và tối đa 1 lần thử lại khi Zod báo sai cấu trúc; (4) chạy bộ quy tắc xác định gồm chuẩn hóa số tiền và từ lóng theo config/lexicon_v1.json, chuẩn hóa ngày tương đối theo múi giờ Asia/Ho_Chi_Minh, ánh xạ danh mục theo thứ tự ưu tiên merchant trước keyword với ranh giới từ Unicode tiếng Việt và chuẩn hóa động từ khẩu ngữ trong ghi chú; (5) trả bản nháp ở một trong ba trạng thái ready_for_review, needs_clarification hoặc rejected.

Các bất biến nghiệp vụ chính được cưỡng chế bằng cả mã nguồn và ràng buộc cơ sở dữ liệu:

- Số tiền luôn là số nguyên dương (BIGINT > 0); khoảng ngoài 1.000 đến 10.000.000 VND giữ nguyên giá trị kèm cảnh báo.
- Từ lóng trùng đơn vị đo lường vật lý (ví dụ "đổ hai lít xăng", "mua hai chai nước suối") bị chuyển sang clarify (AMBIGUOUS_SLANG) ngay cả khi LLM lỡ đoán số tiền.
- Ngày tương đối được quy đổi hoàn toàn phía máy chủ; cụm mơ hồ (như "tuần rồi", "tháng trước", "đầu tháng", "hôm bữa") lưu transaction_date = NULL với date_status = unknown; ngày tương lai bị chặn (FUTURE_DATE_BLOCKED).
- Ánh xạ danh mục gắn cờ xung đột khi có từ hai quy tắc cùng mức ưu tiên trỏ tới các danh mục khác nhau, và không bao giờ thay đổi số tiền hay ngày giao dịch.
- Khi nhà cung cấp AI trả HTTP 429 hoặc mã 3036, hệ thống dừng gọi AI và trả HTTP 503 (PROVIDER_QUOTA_EXCEEDED), mở lối nhập câu chữ hoặc nhập tay.

## 3.3. Thiết kế cơ sở dữ liệu và bảo mật RLS

Lược đồ nghiệp vụ public gồm sáu bảng chính được quản lý bằng migration SQL (0001_init_schema.sql, 0002_seed_defaults.sql, 0003_grants_and_permissions.sql): user_roles, categories (12 danh mục whitelist mặc định cùng danh mục cá nhân), transactions (ràng buộc UNIQUE theo cặp (user_id, request_id) bảo đảm idempotency và CHECK nhất quán giữa date_status và transaction_date), category_mappings, budgets (hạn mức tháng YYYY-MM) và ai_logs (chỉ lưu metadata kỹ thuật, không có cột audio, transcript, email hay signed URL).

Toàn bộ sáu bảng đều bật RLS. Vai trò quản trị nằm riêng ở user_roles và kiểm tra qua hàm SECURITY DEFINER is_admin(). Bảng transactions không có chính sách cấp quyền cho quản trị viên đọc dữ liệu của người dùng khác. Dữ liệu nghiên cứu được cô lập ở schema research (participants, clips, withdrawal_requests, user_study_trials, user_study_surveys qua migration 0004_user_study_logs.sql), chỉ cấp quyền truy cập cho service_role phía máy chủ.

## 3.4. Đặc tả API chính

| Endpoint | Quyền | Vai trò |
|---|---|---|
| POST /api/ai/parse-voice | User | Kiểm tra magic bytes, gọi STT + LLM + Rules, ghi ai_logs, trả bản nháp |
| POST /api/ai/parse-text | User | Nhánh nhập câu chữ dự phòng (bỏ qua STT), trả cùng định dạng bản nháp |
| POST /api/transactions/confirm | User | Lưu idempotent theo (user_id, request_id), cập nhật edited_fields vào ai_logs |
| GET/POST/PATCH/DELETE /api/transactions | User | Quản lý giao dịch cá nhân qua RLS |
| GET/POST/PATCH/DELETE /api/categories, /api/mappings | User | Quản lý danh mục cá nhân và quy tắc ánh xạ |
| GET/PUT/DELETE /api/budgets | User | Ngân sách tháng và cảnh báo 80% / 100% (chỉ tính chi exact) |
| GET /api/reports/summary, /export-csv | User | Thống kê tháng, tách mục unknown, xuất CSV UTF-8 BOM chống chèn công thức |
| GET/POST/PATCH/DELETE /api/admin/* | Admin (is_admin) | Quản lý user/vai trò, danh mục mặc định, mapping/xung đột, ai_logs (chặn user thường 403) |
| /api/research/* | Cổng khóa S-03/S-04 | Thu thập nghiên cứu khi RESEARCH_COLLECTION_ENABLED=true và rút dữ liệu bằng mã rút lui |
