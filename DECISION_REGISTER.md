# DECISION_REGISTER.md — Sổ Quản lý Quyết định Dự án Ví Thông Minh (Smart Wallet)

> **Tên đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Học phần:** Luận văn tốt nghiệp — Ngành Kỹ thuật phần mềm, Trường CNTT&TT, Đại học Cần Thơ  
> **Cập nhật lần cuối:** 26/12/2026  
> **Nguyên tắc sử dụng:** Mọi thay đổi đối với quyết định có trạng thái `ACCEPTED / LOCKED` hoặc bất biến `INV-xx` phải nêu rõ bằng chứng, lý do và được chủ dự án phê duyệt trước khi cập nhật mã nguồn hay tài liệu liên quan (`AGENTS.md`, `SPEC.md`, `IMPLEMENTATION_ROADMAP.md`, `TEST_PLAN.md`, `docs/ĐỀ CƯƠNG LUẬN VĂN TỐT NGHIỆP_FINAL.docx`).

---

## 1. Quy ước trạng thái

| Trạng thái | Ý nghĩa |
|---|---|
| `ACCEPTED / LOCKED` | Đã thống nhất và khóa; mọi thiết kế/code phải tuân thủ nghiêm ngặt. |
| `PENDING / NEEDS PROTOTYPE` | Đã chọn hướng đi nhưng cần thử nghiệm trên tài khoản/thiết bị thật để chốt thông số cụ thể. |
| `NEEDS SUPERVISOR CONFIRMATION` | Cần giảng viên hướng dẫn (GVHD) hoặc đơn vị phụ trách xác nhận trước khi thực hiện. |
| `BLOCKED` | Chưa thể hoàn tất do thiếu điều kiện phần cứng/phê duyệt. |
| `REJECTED` | Đã loại bỏ chính thức; không tự ý đưa trở lại MVP. |

---

## 2. Các Bất biến không được vi phạm (`INV-xx`)

| Mã | Bất biến | Trạng thái | Kiểm chứng bắt buộc |
|---|---|---|---|
| `INV-01` | **Human-in-the-loop bắt buộc:** AI chỉ tạo bản nháp (`ready_for_review` / `needs_clarification` / `rejected`); không bao giờ tự động ghi dòng giao dịch vào `transactions` trước khi người dùng xác nhận. | `ACCEPTED / LOCKED` | Test API + UI flow |
| `INV-02` | **Số tiền nguyên dương VND:** Mọi số tiền giao dịch là số nguyên dương (`BIGINT > 0`), không dùng số thực; từ lóng mơ hồ phải hỏi lại, không tự đoán. | `ACCEPTED / LOCKED` | Unit test + DB `CHECK` |
| `INV-03` | **Chuẩn hóa ngày xác định phía server:** LLM chỉ trả biểu thức ngày (`date_expression`), server quy đổi theo múi giờ `Asia/Ho_Chi_Minh` và `captured_at`; chặn ngày tương lai; ngày chưa xác định lưu `transaction_date = NULL` kèm `date_status = 'unknown'` và không cộng vào ngân sách/báo cáo tháng. | `ACCEPTED / LOCKED` | Unit test + DB `CHECK` |
| `INV-04` | **Idempotency khi xác nhận lưu:** Mỗi yêu cầu nhập sinh một UUID `request_id`; xác nhận lưu bắt buộc có ràng buộc `UNIQUE (user_id, request_id)` để retry/double-click/timeout không tạo giao dịch trùng. | `ACCEPTED / LOCKED` | Integration test retry |
| `INV-05` | **Cô lập dữ liệu bằng RLS:** Mọi bảng dữ liệu người dùng bật Row Level Security (RLS); `user_id` luôn lấy từ phiên JWT xác thực phía server, không tin dữ liệu client gửi. | `ACCEPTED / LOCKED` | Test 2 tài khoản chéo |
| `INV-06` | **Quyền Admin kiểm tra phía server & DB:** Vai trò quản trị lưu ở bảng riêng `user_roles`, kiểm tra qua hàm `is_admin()` ở server/Route Handler; admin không mặc định xem giao dịch cá nhân của user; `service_role` key không bao giờ xuất hiện ở client. | `ACCEPTED / LOCKED` | Test gọi API admin bằng user thường (`403`) + kiểm bundle |
| `INV-07` | **Nhật ký `ai_logs` sạch PII/dữ liệu nhạy cảm:** Tuyệt đối không ghi audio thô, transcript, email/PII, API key/token hoặc signed URL vào `ai_logs` hay `console.log`. | `ACCEPTED / LOCKED` | Code review + log audit |
| `INV-08` | **Không tự động gửi hàng loạt khi offline:** Service Worker chỉ cache app shell tĩnh; bản nháp offline (IndexedDB, TTL ≤ 24 giờ) chỉ gửi lại khi người dùng chủ động bấm và giữ nguyên `request_id`. | `ACCEPTED / LOCKED` | Test offline/online PWA |
| `INV-09` | **Giới hạn audio & kiểm tra 2 lớp:** Audio dài mục tiêu 3–7 giây, dung lượng ≤ 2 MB (dưới giới hạn 4,5 MB của Vercel Functions); bắt buộc kiểm tra lại MIME/magic bytes, kích thước và thời lượng ở cả client và backend. | `ACCEPTED / LOCKED` | Test upload file lỗi/giả MIME/>2 MB |
| `INV-10` | **Trung thực học thuật & đo lường:** Không dùng điểm confidence tự khai của LLM để báo cáo calibration; không gộp ca hỏi làm rõ/từ chối đúng vào lỗi; không loại mẫu lỗi kỹ thuật; tập test đóng băng chạy đúng một lần. | `ACCEPTED / LOCKED` | Protocol Gate 5 |
| `INV-11` | **Cổng xác minh bắt buộc trước khi kết luận xong:** Mọi thay đổi mã nguồn chỉ được kết luận hoàn thành sau khi đã chạy thực tế đầy đủ **`build`**, **`lint`**, **`unit test`** (và `typecheck` nếu tách riêng), đồng thời **tự đọc kỹ toàn bộ log lỗi (`stdout`/`stderr`)** và xử lý triệt để mọi lỗi phát sinh. Không bao giờ báo xong khi chưa chạy hoặc chưa đọc log. | `ACCEPTED / LOCKED` | Bắt buộc ở mọi phase triển khai |

---

## 3. Quyết định Kiến trúc & Phạm vi (`D-xx`)

| Mã | Quyết định | Trạng thái | Lý do & Ngày chốt | Ảnh hưởng |
|---|---|---|---|---|
| `D-01` | **Loại hình & Tên đề tài:** Luận văn tốt nghiệp (khung tối đa 12 tuần, tối ưu hoàn thành sớm), đổi tên chính thức thành *“Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt”*. Cấu trúc báo cáo trình bày theo các chương chuẩn gọn mạch lạc. | `ACCEPTED / LOCKED` | Chủ dự án chốt ngày 25/12/2026 | Toàn bộ tài liệu & đề cương v1.2 |
| `D-02` | **Cross-platform PWA (Android Chrome + iOS Safari):** Một codebase PWA dùng chung cho Android Chrome và iOS Safari (tab + Add to Home Screen), kèm trang Admin tối giản trên PC. Không làm Mobile Native (React Native/Flutter/APK). | `ACCEPTED / LOCKED` | Chủ dự án chốt ngày 25/12/2026 theo `AGENTS.md` | `SPEC.md`, `TEST_PLAN.md`, đề cương v1.2 |
| `D-03` | **Rủi ro phần cứng iPhone thật:** Tác giả hiện có thiết bị Android thật nhưng **chưa có iPhone cá nhân**. Mọi tuyên bố hỗ trợ iOS chỉ có trạng thái `NEEDS REAL IPHONE VERIFICATION` cho tới khi mượn được iPhone thật để chạy đủ kịch bản Safari tab + PWA Home Screen. | `PENDING / NEEDS PROTOTYPE` | Trung thực bằng chứng kiểm thử (`AGENTS.md` mục 6.6) — 25/12/2026 | `TEST_PLAN.md`, `IMPLEMENTATION_ROADMAP.md` |
| `D-04` | **Trọng tâm phát triển — AI cốt lõi sâu, quản lý thu chi đủ dùng:** Tập trung hoàn thiện quy trình AI đầu-cuối (`giọng nói → văn bản → trích xuất → kiểm tra → bản nháp → xác nhận → lưu`) và đánh giá số liệu thực tế; các chức năng quản lý giao dịch, danh mục/ngân sách, thống kê/CSV và admin chỉ làm mức đủ dùng, không phình rộng. | `ACCEPTED / LOCKED` | Chủ dự án chốt ngày 25/12/2026 để tối ưu thời gian và thuyết phục khoa học | `SPEC.md`, `IMPLEMENTATION_ROADMAP.md` |
| `D-05` | **Stack công nghệ MVP:** Next.js App Router + React + TypeScript + Tailwind CSS + Zod + Next.js Route Handlers (Node.js Runtime trên Vercel Hobby) + Supabase (Auth, PostgreSQL + RLS, Storage private). Loại Prisma, Redis, microservices, Kubernetes, Docker bắt buộc. | `ACCEPTED / LOCKED` | Ít thành phần, dễ bảo trì, không bỏ qua RLS — 22/12/2026 | `SPEC.md` |
| `D-06` | **Kiểm chứng phiên bản dependency đã khóa:** Đã xác minh trên `npm` với Node.js `v24.13.0` / `npm 11.7.0` và ghim chính xác trong `package.json` + `package-lock.json`: `next@16.5.3`, `react@19.3.1`, `react-dom@19.3.1`, `zod@4.6.7`, `@supabase/supabase-js@2.121.0`, `@supabase/ssr@0.12.7` (ghim chặt nhánh `0.x`), `typescript@6.0.3` (`<6.1.0` tương thích `eslint-config-next@16.5.3`), `tailwindcss@4.3.5`, `@tailwindcss/postcss@4.3.5`, `eslint@9.39.5` (tương thích peer của `eslint-plugin-react`/`eslint-plugin-import`), `eslint-config-next@16.5.3`, `vitest@5.1.2`. | `ACCEPTED / LOCKED` | Xác minh `npm install`, `lint`, `typecheck`, `test`, `build` pass ngày 26/12/2026 (`AGENTS.md` §4.2, `INV-11`) | `package.json`, `package-lock.json` |
| `D-07` | **Pipeline AI 2 bước tách biệt qua Adapter:** Tách rõ 2 interface `STTProvider` (`Audio → Transcript`) và `ExtractionProvider` (`Transcript → Structured JSON`) nối tiếp tầng kiểm tra xác định (`Zod + Business Rules + Mapping`). Không gộp thành 1 bước đen để bảo toàn khả năng gỡ lỗi, đo riêng WER/CER (RQ1), Extraction F1 (RQ2) và ablation B0–B3. | `ACCEPTED / LOCKED` | Chủ dự án giao chọn phương án tối ưu nhất — 25/12/2026 | `SPEC.md`, `TEST_PLAN.md` |
| `D-08` | **Không dùng Web Speech API làm STT chính:** Trình duyệt chỉ dùng `getUserMedia()` + `MediaRecorder` + `MediaRecorder.isTypeSupported()` gửi audio về server; luôn có ô nhập câu chữ dự phòng khi còn mạng nhưng micro/STT lỗi. | `ACCEPTED / LOCKED` | Tương thích đa trình duyệt Android/iOS — 22/12/2026 | `SPEC.md` |
| `D-09` | **Kiểm soát phản hồi 3 trường hợp + Đánh giá 4 nhóm độc lập:** Ứng dụng phân biệt `extract` (bản nháp), `clarify` (hỏi làm rõ) và `reject` (từ chối ngoài phạm vi như nhiều giao dịch/câu). Đánh giá báo cáo tách riêng 4 nhóm: (a) trích xuất chính xác, (b) từ chối/làm rõ đúng, (c) trích xuất sai, (d) lỗi kỹ thuật. | `ACCEPTED / LOCKED` | Chuẩn hóa đánh giá khoa học — 22/12/2026 | `SPEC.md`, `TEST_PLAN.md` |
| `D-10` | **Quy tắc mapping xác định:** Bảng `category_mappings` ưu tiên khớp `merchant` trước `keyword`, khớp theo ranh giới từ tiếng Việt; nhiều mapping ra danh mục khác nhau → gắn cờ xung đột cho người dùng chọn; mapping không bao giờ thay đổi số tiền hay ngày. | `ACCEPTED / LOCKED` | Kiểm soát tính tất định & hỗ trợ ablation B2 vs B3 — 22/12/2026 | `SPEC.md` |
| `D-11` | **Cỡ mẫu bộ dữ liệu giọng nói 100 clip (speaker-disjoint):** Giảm từ 120 clip xuống **100 clip** (`10 người × 10 clip`: 4 rõ, 3 tự nhiên, 3 khó mỗi người), chia **5 người / 50 clip dev** và **5 người / 50 clip test**, ngân hàng câu không trùng nhau; bổ sung **50 câu văn bản biên** và **tập OOS (nhiều giao dịch)** báo cáo riêng. | `ACCEPTED / LOCKED` | Chủ dự án chốt giảm còn 100 clip ngày 25/12/2026 | `AGENTS.md`, `TEST_PLAN.md`, đề cương v1.2 |
| `D-12` | **Ngân sách cứng 0 VNĐ/tháng (không thẻ, không billing):** Chỉ dùng mã nguồn mở và gói dịch vụ miễn phí theo quota không yêu cầu nạp tiền/gắn thẻ. Khi hết quota AI trả `503 PROVIDER_QUOTA_EXCEEDED`, dừng AI và chuyển sang nhập câu chữ; không tự động nâng gói hay đổi provider. | `ACCEPTED / LOCKED` | Chủ dự án giữ ràng buộc 0 VNĐ & chọn Cloudflare — 25/12/2026 | Toàn bộ hệ thống |
| `D-13` | **Xác thực tối giản không tốn phí SMTP/SMS:** Tài khoản demo/user/admin dùng email + mật khẩu tạo qua Supabase Admin API (`email_confirm: true`), không SMS OTP, không custom SMTP trả phí; trang thu âm `/research` dùng Supabase Anonymous Sign-In (giới hạn 30 req/giờ/IP, dọn định kỳ). | `ACCEPTED / LOCKED` | Đảm bảo 0 VNĐ/tháng — 22/12/2026 | `SPEC.md` |
| `D-14` | **Xuất CSV an toàn:** Chỉ xuất dữ liệu của user đang đăng nhập, chèn UTF-8 BOM để mở đúng tiếng Việt trong Excel và chống CSV Formula Injection (escape tiền tố `=`, `+`, `-`, `@`, `\t`, `\r`). | `ACCEPTED / LOCKED` | An toàn dữ liệu & trải nghiệm người dùng Việt — 22/12/2026 | `SPEC.md`, `TEST_PLAN.md` |
| `D-15` | **Chính sách lưu trữ & xóa audio:** Bucket `app-audio` và `research-audio` đều private, truy cập bằng signed URL ≤ 5 phút (không ghi log). Audio nghiệp vụ xóa ngay sau khi có transcript (tối đa 7 ngày nếu lỗi); audio nghiên cứu (chỉ khi có đồng thuận B) xóa trong vòng 30 ngày sau buổi bảo vệ; hỗ trợ rút dữ liệu theo mã rút lui trong tối đa 7 ngày làm việc. | `ACCEPTED / LOCKED` | Bảo vệ quyền riêng tư giọng nói (giả danh hóa, không tuyên bố ẩn danh) — 22/12/2026 | `SPEC.md`, Consent |

---

## 4. Quyết định Nhà cung cấp & Hạ tầng (`P-xx`)

| Mã | Nhà cung cấp / Thành phần | Vai trò | Trạng thái | Ghi chú & Điều kiện xác minh tại Gate 1 |
|---|---|---|---|---|
| `P-01` | **Cloudflare Workers AI Free — STT (`@cf/openai/whisper-large-v3-turbo`)** | STT chính (`STTProvider`) | `ACCEPTED / LOCKED` | **Khóa ngày 26/12/2026 sau pilot trên tài khoản thật:** chạy file ghi âm tiếng Việt thực tế `test1.m4a` (64.981 bytes) qua REST API → HTTP 200, độ trễ `1.929ms`, transcript chính xác nguyên văn (`"Sáng nay ăn bún hết 45.000."`). Bản base `@cf/openai/whisper` bị loại vì từ chối đầu vào base64 JSON (`AiError: Bad input`). Tương thích `audio/webm` trên Android Chrome sẽ tiếp tục kiểm chứng khi chạy luồng Voice UI. Dùng chung hạn mức 10.000 Neurons/ngày, không gắn thẻ. |
| `P-02` | **Cloudflare Workers AI Free — LLM (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`)** | Trích xuất chính (`ExtractionProvider`) | `ACCEPTED / LOCKED` | **Khóa ngày 26/12/2026 sau pilot trên tài khoản thật:** với `temperature = 0`, `response_format: { type: "json_schema" }` (`SCHEMA_VERSION = v1.0`) và prompt few-shot (`prompts/extraction_v1.md`) trên 6 câu tiếng Việt chưa từng thấy trong few-shot → HTTP 200, **6/6** hợp lệ lược đồ, **6/6** khớp `outcome` và **6/6** khớp `amount_vnd`, độ trễ ~2,1–4,2s. Bản `@cf/meta/llama-3.1-8b-instruct` bị loại (chỉ khớp `1/6` zero-shot). Dùng chung 10.000 Neurons/ngày, không gắn thẻ. |
| `P-03` | **Groq Free (STT + LLM)** | Phương án dự phòng 0 VNĐ có điều kiện | `PENDING / NEEDS PROTOTYPE` | Không tích hợp làm multi-provider trong MVP; chỉ kích hoạt đánh giá thay thế nếu `P-01`/`P-02` gặp blocker kỹ thuật không khắc phục được (ví dụ codec không tương thích hoặc ngừng miễn phí) và phải xác minh không yêu cầu thẻ/nạp tiền + GVHD duyệt. |
| `P-04` | **Gemini API (Free Tier & Paid Tier / Google AI Pro)** | Ứng viên từng cân nhắc | `REJECTED` | **Loại ngày 25/12/2026:** Gemini API Free Tier tại Việt Nam dùng nội dung để cải thiện sản phẩm và có thể có người đọc (không phù hợp dữ liệu tình nguyện viên); dùng 10 USD/tháng credit từ Google AI Pro bắt buộc gắn thẻ thanh toán/Google Cloud Billing (trái `D-12`). |
| `P-05` | **OpenAI API / Google STT V2 / Vercel Pro / Supabase Pro / Custom Domain / SMS OTP / Custom SMTP trả phí** | Dịch vụ trả phí | `REJECTED` | Trái ràng buộc cứng 0 VNĐ/tháng (`D-12`). |
| `P-06` | **Vercel Hobby + Supabase Free** | Hosting Backend/PWA + DB/Auth/Storage | `ACCEPTED / LOCKED` | **Đã xác minh trên tài khoản thật ngày 26/12/2026:** Vercel Hobby (`0 VNĐ`, không gắn thẻ), domain Production `https://smart-wallet-td.vercel.app`, `Node.js 24.x`, Function Region `sin1` (Singapore), đã tắt AI Training opt-out và lưu ảnh minh chứng tại `docs/Ảnh minh chứng/Tắt data_preference trên vercel.jpg`; Supabase Free vùng `ap-southeast-1` (Singapore), đã chạy migrations `0001..0004`, đã expose schema `research` chỉ cho `service_role` (chặn `anon` `401/42501` và `authenticated` `403/42501`), 2 bucket `app-audio` và `research-audio` đều `public=false`. Hạ tầng đã sẵn sàng; riêng việc mở `RESEARCH_COLLECTION_ENABLED=true` vẫn chờ GVHD xác nhận `S-02..S-04`. Tiếp tục duy trì chống tạm dừng Supabase 7 ngày và `pg_dump` backup định kỳ. |

---

## 5. Nội dung cần GVHD / Đơn vị phụ trách xác nhận (`S-xx`)

| Mã | Nội dung cần xác nhận | Trạng thái | Thời hạn | Phương án nếu chưa được chấp thuận |
|---|---|---|---|---|
| `S-01` | Xác nhận tên đề tài chính thức: *“Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt”* và triển khai đề tài. | `ACCEPTED / LOCKED` | Đã xong (25/12/2026) | GVHD đã chốt đề tài cho phép triển khai. |
| `S-02` | Xác nhận điều chỉnh cỡ mẫu bộ dữ liệu giọng nói từ 120 clip xuống **100 clip** (10 người × 10 clip, 50 dev / 50 test speaker-disjoint) + 50 câu biên + OOS. | `ACCEPTED / LOCKED` | Đã chốt (26/12/2026) | Chủ dự án đã xác nhận cỡ mẫu 100 clip (50 dev / 50 test speaker-disjoint) + 50 câu biên + 20 OOS. |
| `S-03` | Xác nhận nội dung biểu mẫu đồng thuận điện tử (A/B tách biệt), quy trình chuyển dữ liệu xuyên biên giới (Vercel, Supabase Singapore, Cloudflare Workers AI subprocessors Mỹ/Anh) và quy trình lưu/xóa/rút dữ liệu theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 & NĐ 356/2025/NĐ-CP. | `ACCEPTED / LOCKED` | Đã chốt (26/12/2026) | Chủ dự án phê duyệt triển khai đúng quy định pháp luật và báo cáo lại GVHD: (1) chỉ nhận người ≥18 tuổi; (2) chỉ ghi âm câu mô phỏng, tuyệt đối không quay video/camera, không thu họ tên/email/SĐT/tài chính thật; (3) đồng thuận A (bắt buộc xử lý dịch vụ) và B (tự nguyện lưu nghiên cứu) tách biệt; (4) giả danh hóa `P-XXXX` + mã rút lui băm SHA-256 `W-XXXX-XXXX` xử lý xóa ≤7 ngày làm việc; (5) công khai xử lý xuyên biên giới (Vercel, Supabase Singapore, Cloudflare Workers AI ZDR) và xóa sạch sau 30 ngày bảo vệ. |
| `S-04` | Xác nhận việc sử dụng gói **Vercel Hobby** (điều khoản phi thương mại + bằng chứng opt-out huấn luyện AI/ML) cho trang thu thập dữ liệu nghiên cứu. | `ACCEPTED / LOCKED` | Đã chốt (26/12/2026) | Chủ dự án chấp nhận dùng Vercel Hobby phi thương mại kèm bằng chứng opt-out huấn luyện AI/ML. |
| `S-05` | Thống nhất cách ghi nhận phạm vi iOS nếu đến Gate 4 vẫn chưa mượn được iPhone thật (chỉ công bố kiểm thử xác minh trên Android Chrome và ghi rõ iOS ở trạng thái thiết kế tương thích chưa xác minh trên thiết bị thật). | `IN PROGRESS (TEST IPHONE SỚM)` | Trước Gate 4 | Chủ dự án sẽ mượn iPhone thật kiểm thử sớm trước Gate 4; vẫn tuân thủ `D-03` (chỉ tuyên bố đã xác minh iOS sau khi có biên bản máy thật). |

---

## 6. Cổng kiểm soát tiến độ (`G1–G5`)

| Cổng | Mốc mục tiêu | Điều kiện bắt buộc để vượt cổng | Trạng thái hiện tại (26/12/2026) |
|---|---|---|---|
| `G1` | Cuối Tuần 2 | Pilot Cloudflare Workers AI (STT + LLM) trên tài khoản thật thành công; khóa model ID, xác minh 0 VNĐ không thẻ, xử lý `503 PROVIDER_QUOTA_EXCEEDED`; Auth + RLS + PWA shell chạy; GVHD xác nhận `S-01`..`S-04` trước khi mở thu 100 clip. | `ĐẠT (PASSED)` — đã khóa `P-01`/`P-02`, xác minh 0 VNĐ, Auth/RLS/PWA & `S-01..S-04` (còn chụp bổ sung ảnh trang gói Cloudflare Free). |
| `G2` | Cuối Tuần 4 | Pipeline AI hoàn chỉnh (`ghi âm → upload → STT → LLM → Zod/rules → draft → confirm idempotent`) chạy trọn vẹn trên Android thật; xử lý đủ lỗi & fallback nhập chữ; đạt ≥50 clip có nhãn (tập dev) và chốt chỉ tiêu tham chiếu. | `CHƯA VƯỢT ĐẦY ĐỦ` — phần mềm pipeline AI & đánh giá văn bản Dev-50 đã xong; chờ thu & gán nhãn ≥ 50 clip audio thật tập dev. |
| `G3` | Cuối Tuần 5 | Đủ 4 nhóm chức năng (mức đủ dùng) + Admin tối giản vận hành đầu-cuối; hoàn tất thu và gán nhãn 100 clip + 50 câu biên + OOS (hoặc phương án giảm mẫu được ghi nhận). | `CHƯA VƯỢT ĐẦY ĐỦ` — đủ 4 nhóm chức năng + Admin + nâng cấp UI/CSV/Icon/Live Voice; chờ hoàn tất 100 clip audio thật có nhãn vàng. |
| `G4` | Cuối Tuần 6–7 | **Đóng băng phạm vi tính năng** (chỉ sửa lỗi); vượt toàn bộ test chức năng, bảo mật RLS/403, kiểm thử máy Android thật (+ iPhone thật nếu mượn được); deploy HTTPS ổn định; đã quay video demo dự phòng. | `CHƯA VƯỢT` — đã pass `INV-11` (23/23 files, 88/88 tests — 21/21 `TEST_PLAN.md §2`), người dùng xác nhận đã chạy migration `0005` + `verify:security` / `verify:e2e` (27/12/2026); chờ deploy nhánh mới, hoàn tất `DEVICE_TEST_LOG.md` (Android + iPhone `D-03`), `pg_dump`, quay video demo & đóng băng phạm vi. |
| `G5` | Tuần 8–9 | Đóng băng model/prompt/schema/lexicon/mapping/ngưỡng; chạy đánh giá tập test (50 clip + 50 câu biên + OOS + ablation B0–B3) **đúng 1 lần**; hoàn tất khảo sát người dùng AB/BA (5–10 người); có bảng số liệu & phân tích lỗi đầy đủ. | `CHƯA THỰC HIỆN` — script đánh giá & `/app/study` đã sẵn sàng (khóa `--confirm-gate5-freeze`); chờ vượt Gate 4, 100 clip và khảo sát AB/BA. |
