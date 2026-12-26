# Ví Thông Minh (Smart Wallet) — Cross-platform PWA

> **Tên đề tài luận văn tốt nghiệp:** *“Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt”*  
> **Trường CNTT&TT — Đại học Cần Thơ**  
> **Ngân sách vận hành:** **0 VNĐ/tháng** (không gắn thẻ thanh toán, không bật billing).

## 1. Kiến trúc & Stack đã khóa (`D-05`, `D-06`, `P-01`, `P-02`)

- **Frontend / PWA:** Next.js `16.5.3` (App Router, `src/proxy.ts`), React `19.3.1`, TypeScript `6.0.3`, Tailwind CSS `4.3.5`, Service Worker viết tay tối giản (`INV-08`), IndexedDB offline drafts TTL ≤ 24 giờ.
- **Backend / API:** Next.js Route Handlers (Node.js Runtime), Zod `4.6.7`.
- **CSDL / Auth / Storage:** Supabase Free (`ap-southeast-1` Singapore), `@supabase/supabase-js@2.121.0`, `@supabase/ssr@0.12.7`, PostgreSQL + RLS bắt buộc (`INV-05`, `INV-06`), 2 bucket private `app-audio` & `research-audio`.
- **AI Pipeline (`Cloudflare Workers AI Free` — 10.000 Neurons/ngày):**
  - `STTProvider` (`P-01`): **`@cf/openai/whisper-large-v3-turbo`** (`task: transcribe`, `language: vi`, `vad_filter: true`, `initial_prompt` tiếng Việt chi tiêu) + tiền xử lý WAV 16 kHz mono PCM chuẩn hóa biên độ trong trình duyệt.
  - `ExtractionProvider` (`P-02`): **`@cf/meta/llama-3.3-70b-instruct-fp8-fast`** (`temperature: 0`, `json_schema` v1.0, few-shot tiếng Việt, retry tối đa 1 lần).
  - Bộ quy tắc xác định thuần TypeScript (`src/lib/rules/`): chuẩn hóa số tiền/từ lóng (`config/lexicon_v1.json`), ngày giờ `Asia/Ho_Chi_Minh`, mapping `merchant > keyword` ranh giới từ Unicode tiếng Việt, chuẩn hóa động từ lóng trong ghi chú (`"Đá phở"` → `"Ăn phở"`).

## 2. Cài đặt & Chạy trên máy cục bộ

```powershell
# 1. Cài đặt đúng lockfile
npm ci

# 2. Tạo file biến môi trường (tuyệt đối không commit .env.local)
Copy-Item .env.example .env.local
# Điền Supabase URL / ANON KEY / SERVICE ROLE KEY và Cloudflare ACCOUNT ID / API TOKEN

# 3. Chạy 4 file migration theo thứ tự trong Supabase SQL Editor:
#    supabase/migrations/0001_init_schema.sql
#    supabase/migrations/0002_seed_defaults.sql
#    supabase/migrations/0003_grants_and_permissions.sql
#    supabase/migrations/0004_user_study_logs.sql

# 4. Tạo 2 Storage bucket PRIVATE (public = false): app-audio và research-audio

# 5. Chạy ứng dụng
npm run dev
```

## 3. Các tuyến đường chính

- `/` — Trang chủ PWA & trạng thái kết nối dịch vụ
- `/login` — Đăng nhập Email + Mật khẩu
- `/offline` — Trang ngoại tuyến tĩnh (Service Worker)
- `/app/voice` — Nhập giao dịch bằng giọng nói AI (3–7s) + câu chữ dự phòng + bản nháp Human-in-the-loop
- `/app/transactions` — Danh sách, lọc, tìm kiếm, khối “Chưa xác định ngày”, thêm/sửa/xóa thủ công
- `/app/budgets` — Ngân sách tháng theo danh mục kèm cảnh báo 80% / 100% (`exact` only)
- `/app/reports` — Thống kê tháng, 2 biểu đồ gọn nhẹ, xuất CSV UTF-8 BOM chống formula injection
- `/app/categories` — Quản lý danh mục cá nhân & bảng mapping AI (`merchant > keyword`)
- `/app/study` — Công cụ khảo sát người dùng AB/BA (RQ3: bấm giờ, đếm thao tác, Likert 1–5, xuất CSV)
- `/admin` — Trang quản trị PC tối giản (kiểm tra `is_admin()`, chặn user thường `403`, **không xem giao dịch cá nhân**)
- `/research` & `/research/withdraw` — Cổng thu thập dữ liệu nghiên cứu (tạm khóa bởi `RESEARCH_COLLECTION_ENABLED=false` cho tới khi GVHD duyệt `S-03`/`S-04`) và cổng rút dữ liệu theo mã rút lui

## 4. Lệnh kiểm thử & đánh giá

| Lệnh | Mục đích |
|---|---|
| `npm run lint` | Kiểm tra ESLint toàn dự án |
| `npm run typecheck` | Sinh route types Next.js 16 & kiểm tra TypeScript `strict` |
| `npm run test` | Chạy toàn bộ unit test (Vitest) |
| `npm run build` | Đóng gói production (`next build`) |
| `npm run verify:security` | Kiểm thử trực tiếp RLS, `INV-04`, `SEC-01/04/06/07` trên Supabase thật |
| `npm run verify:e2e` | Kiểm thử HTTP API đầu-cuối (`401`/`403`/idempotency/CSV BOM/fake MIME/locked `/research`) |
| `npm run pilot:cf` | Pilot kiểm thử Cloudflare Workers AI (`--mode=llm` hoặc `--mode=stt --file=...`) |
| `npm run eval:ai` | Đánh giá & Ablation `B0`–`B3` (tập `test` khóa cứng bởi `--confirm-gate5-freeze`) |

## 5. Trạng thái tương thích thiết bị (`D-03`)

- **Android Chrome:** Hỗ trợ chính thức (kiểm thử trực tiếp trên máy Android thật).
- **iOS Safari (tab & Add to Home Screen):** Thiết kế tương thích Cross-platform, trạng thái **`NEEDS REAL IPHONE VERIFICATION`** cho tới khi hoàn tất biên bản kiểm thử trên iPhone thật tại [DEVICE_TEST_LOG.md](docs/DEVICE_TEST_LOG.md).
