# Chương 4. Triển khai và kiểm thử hệ thống

## 4.1. Phiên bản công nghệ và lựa chọn mô hình AI

Các phiên bản thư viện được xác minh tương thích trên môi trường Node.js v24.13.0 và npm 11.7.0 rồi ghim cứng trong package.json và package-lock.json: next@16.5.3, react@19.3.1, react-dom@19.3.1, typescript@6.0.3 (giữ dưới 6.1.0 để tương thích eslint-config-next@16.5.3), tailwindcss@4.3.5, zod@4.6.7, @supabase/supabase-js@2.121.0, @supabase/ssr@0.12.7, eslint@9.39.5 và vitest@5.1.2.

Qua thử nghiệm sơ bộ trực tiếp trên tài khoản Cloudflare Workers AI Free ngày 26/12/2026:

1. Tầng STT (P-01): Mô hình @cf/openai/whisper-large-v3-turbo xử lý tệp ghi âm thật test1.m4a (64.981 byte) trả HTTP 200 trong 1.929 ms với bản gỡ băng chính xác câu nói ("Sáng nay ăn bún hết 45.000."). Mô hình @cf/openai/whisper bản gốc từ chối đầu vào base64 JSON nên đã bị loại.
2. Tầng LLM (P-02): Mô hình @cf/meta/llama-3.3-70b-instruct-fp8-fast với json_schema v1.0, nhiệt độ 0 và prompt few-shot đạt 6/6 hợp lệ lược đồ, 6/6 khớp outcome và 6/6 khớp số tiền trên 6 câu thử nghiệm chưa có trong few-shot (độ trễ từ 2,1 đến 4,2 giây). Mô hình @cf/meta/llama-3.1-8b-instruct chỉ khớp 1/6 ở chế độ zero-shot nên đã bị loại.

## 4.2. Cải tiến thu âm tiếng Việt và chuẩn hóa ghi chú

Trong lần thử thực tế câu "Sáng nay quất ly cafe hết 10 ngàn", cấu hình ghi âm ban đầu (không có initial_prompt, không có vad_filter, không có thời gian mở micro và nén WebM/Opus bitrate mặc định) nhận sai thành "Tháng nay quốc ly cafe hết bờ ngàn.". Nhóm đã triển khai năm cải tiến đồng bộ: (1) chuyển âm thanh trong trình duyệt sang WAV PCM 16-bit đơn kênh 16 kHz, chuẩn hóa biên độ có trần khuếch đại 10x và đệm im lặng 200 ms ở hai đầu; (2) ép channelCount = 1, bật khử ồn/AGC ở bitrate 128 kbps kèm warm-up 250 ms và giữ đuôi 350 ms; (3) bổ sung task = "transcribe", vad_filter = true và initial_prompt từ vựng chi tiêu tiếng Việt cho Whisper; (4) bổ sung thanh đo âm lượng micro trực tiếp, trình nghe lại bản ghi tạm trong bộ nhớ và nút sửa câu nhận dạng để phân tích lại ngay; (5) bổ sung bộ chuẩn hóa động từ khẩu ngữ trong ghi chú (note-normalizer.ts) giúp chuyển các cụm như "Đá phở" thành "Ăn phở" và "Quất ly cafe" thành "Uống cà phê" trong khi bảo vệ các cụm chuẩn như "Uống trà đá" và "Đá banh với bạn". Sau cải tiến, câu thử nghiệm thực tế "Sáng nay đá tô phở hết 25 cành." được nhận dạng chính xác trong 3,0 giây (WAV 16 kHz, 146 KB).

## 4.3. Ngoại tuyến, Service Worker và hoàn thiện chức năng đủ dùng

Ứng dụng sử dụng quy ước src/proxy.ts của Next.js 16 để đồng bộ cookie phiên Supabase SSR qua getClaims() và điều hướng người chưa đăng nhập khỏi /app/* và /admin. Service Worker (public/sw.js) chỉ lưu đệm các tài nguyên tĩnh (/offline, manifest, biểu tượng và /_next/static/*), loại trừ tường minh /api/, /admin, /login, /auth, /research, đường dẫn ký và dữ liệu âm thanh. Khi mất mạng, bản nháp câu chữ được lưu vào IndexedDB với hạn sử dụng tối đa 24 giờ và chỉ gửi lại khi người dùng chủ động nhấn nút.

Các màn hình nghiệp vụ mức đủ dùng đã được triển khai đồng nhất trên thanh điều hướng dưới cùng: /app/voice (nhập giọng nói và câu chữ dự phòng), /app/transactions (lọc, tìm kiếm, tách khối chưa xác định ngày, thêm tay/sửa/xóa), /app/budgets (cảnh báo 80% và 100%), /app/reports (tổng quan tháng, 2 biểu đồ gọn nhẹ, xuất CSV UTF-8 BOM chống chèn công thức), /app/categories (danh mục cá nhân và mapping), /admin (quản trị tối giản PC), /app/study (khảo sát AB/BA RQ3) và /research cùng /research/withdraw (cổng thu thập đang tạm khóa bởi biến môi trường server chờ xác nhận GVHD).

## 4.4. Kết quả kiểm thử tự động và bảo mật thực tế

Tính đến thời điểm hoàn thiện mã nguồn, toàn bộ các tầng kiểm thử tự động đều đạt kết quả thành công trên môi trường cục bộ và Supabase thật:

| Hạng mục kiểm thử | Lệnh / Công cụ | Kết quả thực tế |
|---|---|---|
| Kiểm tra quy chuẩn mã nguồn | npm run lint | Exit 0, 0 lỗi (4 cảnh báo đến từ thư mục công cụ ngoài phạm vi .github/modernize/) |
| Kiểm tra kiểu tĩnh TypeScript | npm run typecheck | Exit 0, 0 lỗi |
| Kiểm thử đơn vị (Unit test) | npm run test (Vitest) | Exit 0, 18/18 file test, 55/55 test case pass (0 cảnh báo Vite) |
| Đóng gói production | npm run build | Exit 0, biên dịch sạch 36 route (Next.js 16.5.3 Turbopack) |
| Rà soát rò rỉ khóa bí mật | Quét .next/static (SEC-05) | 0 khớp đối với SUPABASE_SERVICE_ROLE_KEY, CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID |
| Kiểm thử RLS và bảo mật DB | npm run verify:security | 19/19 kiểm tra pass (cô lập chéo User A/B, chặn Admin xem giao dịch cá nhân, UNIQUE 23505, chặn leo quyền user_roles, ai_logs sạch cột nhạy cảm, 2 bucket private) |
| Kiểm thử tích hợp HTTP API | npm run verify:e2e | 16/16 kiểm tra pass (401 chưa đăng nhập, 403 user thường gọi /api/admin/*, idempotency 201/200, CSV BOM + escape =SUM(A1:A2), chặn MIME giả 400 INVALID_AUDIO_MIME, khóa /research 503) |

Đối với ma trận thiết bị thật (Gate 4), biên bản kiểm thử chi tiết trên hai thiết bị Android Chrome và trạng thái kiểm thử mượn iPhone thật (Safari tab và PWA Add to Home Screen) sẽ được cập nhật vào docs/DEVICE_TEST_LOG.md trước khi đóng băng hệ thống.
