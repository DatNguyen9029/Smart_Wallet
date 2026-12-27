# Checklist Triển khai Vercel Hobby & Vận hành Supabase Free (`P-06`, `S-04`)

> **Ràng buộc cứng:** Chi phí **0 VNĐ/tháng**, không gắn thẻ thanh toán, không nâng gói Pro.  
> **Trạng thái (27/12/2026):** Production `https://smart-wallet-td.vercel.app` (`sin1`, `Node.js 24.x`) đang chạy từ nhánh `main`; người dùng xác nhận đã chạy migration `0005` & `verify:security`/`verify:e2e`, chờ merge và deploy nhánh `feat/ui-ux-csv-icons-realtime-voice`.

## 1. Triển khai Vercel Hobby (HTTPS `*.vercel.app`)

1. Đẩy mã nguồn lên GitHub repository (đảm bảo **không** có `.env.local`, `*.m4a`, `*.webm`).
2. Vào [vercel.com/new](https://vercel.com/new), import repo và chọn gói **Hobby ($0)**.
3. Trong **Project Settings → General / Data Preferences**:
   - Kiểm tra mục **AI/Model Training / Data Sharing** → **TẮT (opt-out)** nếu tài khoản có tùy chọn.
   - Chụp ảnh màn hình cài đặt lưu vào hồ sơ minh chứng cho GVHD (`S-04`).
4. Trong **Project Settings → Functions**:
   - Chọn Function Region ưu tiên **`sin1` (Singapore)** (nếu gói Hobby hỗ trợ chọn vùng; ghi nhận trung thực vùng thực tế nếu không hỗ trợ).
5. Trong **Project Settings → Environment Variables** (thêm đúng cho Production & Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` = URL `https://<ten-du-an>.vercel.app`
   - `SUPABASE_SERVICE_ROLE_KEY` *(không đánh dấu public / không prefix `NEXT_PUBLIC_`)*
   - `CLOUDFLARE_ACCOUNT_ID`
   - `CLOUDFLARE_API_TOKEN`
   - `RESEARCH_COLLECTION_ENABLED` = **`false`** *(chỉ đổi thành `true` sau khi GVHD xác nhận `S-03` & `S-04`!)*
6. Bấm **Deploy** và kiểm tra `https://<ten-du-an>.vercel.app/api/health` trả `200 ok: true` với đủ 3 trạng thái `true`.

## 2. Bảo trì Supabase Free (`ap-southeast-1`)

- **Chống tự pause sau 7 ngày không hoạt động:** mở app hoặc gọi `/api/health` / đăng nhập tối thiểu 1 lần mỗi 5–6 ngày trong giai đoạn triển khai và trước buổi bảo vệ.
- **Sao lưu định kỳ (Backup):** chạy lệnh `pg_dump` (khi cần lưu bản chụp trước Gate 4/5; tuyệt đối không commit file dump chứa dữ liệu người dùng lên Git):
  ```powershell
  pg_dump "$env:SUPABASE_DB_URL" --schema=public --no-owner --no-privileges -f "backup_public_$(Get-Date -Format 'yyyyMMdd').sql"
  ```
- **Xóa dữ liệu nghiên cứu sau bảo vệ (`D-15`):** trong vòng 30 ngày sau buổi bảo vệ luận văn, xóa sạch mọi object trong bucket `research-audio` và truncate/delete `research.clips`, `research.participants`, `research.withdrawal_requests`.

## 3. Lưu bằng chứng trước khi mở thu thập 100 clip

- [ ] Ảnh chụp trang gói Cloudflare Free (không có thẻ thanh toán, quỹ 10.000 Neurons/ngày). *(Chưa chụp bổ sung cho hồ sơ.)*
- [x] Ảnh chụp Vercel Hobby opt-out AI training (`S-04`). *(Đã lưu `docs/Ảnh minh chứng/Tắt data_preference trên vercel.jpg` trên máy tác giả.)*
- [x] Xác nhận của GVHD / chủ dự án cho `S-02` (100 clip), `S-03` (biểu mẫu consent & chuyển dữ liệu xuyên biên giới), `S-04` (Vercel Hobby). *(Đã khóa ngày 26/12/2026 trong `DECISION_REGISTER.md` §5.)*
- [x] Đã chạy `supabase/migrations/0001..0004.sql` trên Supabase Free `ap-southeast-1` (`P-06`).
- [x] Đã chạy `supabase/migrations/0005_category_icons_and_order.sql` trên Supabase SQL Editor và chạy lại `verify:security` / `verify:e2e`. *(Người dùng xác nhận đã hoàn thành ngày 27/12/2026.)*
- [ ] Merge & deploy nhánh `feat/ui-ux-csv-icons-realtime-voice` lên Vercel Production (`https://smart-wallet-td.vercel.app`).
