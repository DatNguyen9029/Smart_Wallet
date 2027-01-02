# Chương 4. Triển khai và kiểm thử hệ thống

## 4.1. Môi trường triển khai, cấu trúc mã nguồn và lựa chọn mô hình

Mã nguồn ứng dụng Ví Thông Minh được khởi tạo và khóa chặt phiên bản trên môi trường `Node.js v24.13.0` và `npm 11.7.0`. Bảng 4.1 liệt kê các thư viện nền tảng đã xác minh tính tương thích và cố định trong `package.json` cùng `package-lock.json` nhằm bảo đảm khả năng tái lập khi cài đặt bằng `npm ci`.

| Lớp kiến trúc | Gói phần mềm | Phiên bản đã khóa | Vai trò kỹ thuật |
|---|---|---|---|
| Khung ứng dụng PWA | `next`, `react`, `react-dom` | `16.5.3`, `19.3.1`, `19.3.1` | App Router, Route Handlers, SSR [25] |
| Ngôn ngữ và kiểu dữ liệu | `typescript`, `zod` | `6.0.3`, `4.6.7` | Kiểm tra kiểu tĩnh (dưới `6.1.0`) và xác thực lược đồ JSON phía máy chủ |
| Giao diện đáp ứng | `tailwindcss`, `@tailwindcss/postcss` | `4.3.5`, `4.3.5` | Thiết kế ưu tiên di động (mobile-first) |
| Trực quan hóa & biểu tượng | `recharts`, `lucide-react` | `3.11.3`, `1.96.0` | Biểu đồ báo cáo và bộ biểu tượng danh mục nhất quán |
| Xác thực và dữ liệu | `@supabase/supabase-js`, `@supabase/ssr` | `2.121.0`, `0.12.7` | Cookie SSR (`getClaims()`), PostgreSQL + RLS và Storage riêng tư [10], [22], [26] |
| Kiểm thử và quy chuẩn | `vitest`, `eslint`, `eslint-config-next` | `5.1.2`, `9.39.5`, `16.5.3` | Kiểm thử đơn vị và kiểm tra quy chuẩn mã nguồn |

Thư mục mã nguồn được tổ chức theo mô-đun rõ trách nhiệm: `src/app/` chứa các trang giao diện và Route Handlers; `src/components/` chứa giao diện tương tác theo từng chức năng; `src/lib/ai/` cài đặt adapter `CloudflareSTTProvider`, `CloudflareExtractionProvider`, prompt và điều phối; `src/lib/rules/` là nguồn chân lý duy nhất cho chuẩn hóa tiền, ngày/thứ trong tuần, ánh xạ danh mục, chuẩn hóa ghi chú, ngân sách, báo cáo và xuất CSV; `src/lib/format/currency.ts` xử lý định dạng `VND`; `src/lib/pwa/` xử lý ghi âm, chuyển đổi WAV `16 kHz` và bản nháp IndexedDB; `supabase/migrations/` quản lý sáu tệp migration SQL (`0001` đến `0006`, nâng bộ quy tắc ánh xạ mặc định lên `250` quy tắc bao phủ xăng dầu, thương hiệu phổ biến và phương ngữ ba miền); `scripts/` chứa các kịch bản pilot, kiểm thử bảo mật, tích hợp E2E và đánh giá AI tách tầng.

Qua thử nghiệm sơ bộ trực tiếp trên tài khoản Cloudflare Workers AI Free ngày 26/12/2026 [27], [30] (đã lưu minh chứng tại `docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`), nhóm đã chốt hai mô hình chính thức:

1. **Tầng STT (`P-01`):** `@cf/openai/whisper-large-v3-turbo` xử lý tệp ghi âm tiếng Việt thực tế `test1.m4a` (`64.981` byte) trả HTTP `200` trong `1.929 ms` với bản gỡ băng chính xác nguyên văn `"Sáng nay ăn bún hết 45.000."` [47]. Mô hình `@cf/openai/whisper` bản gốc từ chối đầu vào base64 JSON nên bị loại [46].
2. **Tầng LLM (`P-02`):** `@cf/meta/llama-3.3-70b-instruct-fp8-fast` kèm `json_schema` `v1.0`, nhiệt độ `0` và few-shot đạt `6/6` hợp lệ lược đồ, `6/6` khớp `outcome` và `6/6` khớp số tiền trên 6 câu thử nghiệm chưa có trong few-shot (độ trễ từ `2,1` đến `4,2` giây) [29]. Mô hình `@cf/meta/llama-3.1-8b-instruct` chỉ khớp `1/6` ở chế độ zero-shot nên bị loại.

Hệ thống được triển khai thực tế tại địa chỉ `https://smart-wallet-td.vercel.app` trên gói Vercel Hobby (`Node.js 24.x`, Function Region `sin1` Singapore, đã tắt tùy chọn AI Training opt-out và lưu ảnh minh chứng tại `docs/Ảnh minh chứng/Tắt data_preference trên vercel.jpg`) [15], [16], [18], [23], [31]. Cơ sở dữ liệu và lưu trữ chạy trên Supabase Free vùng `ap-southeast-1` (Singapore) với đủ hai bucket riêng tư `app-audio` và `research-audio` (`public = false`) [17], [24], [26]. Nhằm duy trì ổn định gói miễn phí 0 VNĐ/tháng, dự án áp dụng kiểm tra sức khỏe định kỳ tránh tạm dừng sau 7 ngày không hoạt động và sao lưu cơ sở dữ liệu bằng `pg_dump` trước mỗi mốc đánh giá lớn [33], [34]. Riêng schema `research` được mở qua Data API nhưng khóa quyền chặt chẽ chỉ cho `service_role`, đảm bảo `anon` và `authenticated` bị từ chối với mã `42501`.

## 4.2. Hiện thực các cải tiến kỹ thuật từ kiểm thử thực tế

Trong quá trình chạy thử nghiệm giọng nói trực tiếp trên trình duyệt, sáu vấn đề thực tiễn đã được phát hiện và khắc phục triệt để trong mã nguồn:

1. **Tiền xử lý âm thanh WAV PCM 16 kHz mono (Hình 4.1):** Ở cấu hình thu âm ban đầu (chưa có `initial_prompt`, `vad_filter` hay thời gian mở micro), câu nói `"Sáng nay quất ly cafe hết 10 ngàn"` bị nhận sai thành `"Tháng nay quốc ly cafe hết bờ ngàn."`. Nhóm đã xây dựng luồng tiền xử lý ngay trên trình duyệt như thể hiện ở Hình 4.1: ép `channelCount = 1`, bật khử ồn và AGC ở `128 kbps`, đệm mở micro `250 ms` cùng giữ đuôi `350 ms`, chuyển đổi bằng `OfflineAudioContext` sang WAV PCM 16-bit đơn kênh `16 kHz`, chuẩn hóa biên độ đỉnh (trần khuếch đại `10x`), đệm im lặng `200 ms` hai đầu rồi gửi kèm `task = "transcribe"`, `vad_filter = true` và `initial_prompt` từ vựng chi tiêu tiếng Việt cho Whisper. Giao diện bổ sung thanh đo âm lượng micro trực tiếp, trình nghe lại bản ghi tạm trong RAM và ô sửa transcript để phân tích lại ngay. Sau cải tiến, câu khẩu ngữ `"Sáng nay đá tô phở hết 25 cành."` được nhận dạng chính xác trong `3,0` giây (tệp WAV `16 kHz`, `146 KB`).

```mermaid
flowchart LR
    MIC["Micro thiết bị\n(1 kênh, khử ồn, AGC, 128 kbps)"] --> BUF["Warm-up 250 ms\n& giữ đuôi 350 ms"]
    BUF --> DEC["Giải mã AudioContext\n(OfflineAudioContext)"]
    DEC --> RES["Downmix Mono\n& Resample 16 kHz"]
    RES --> NORM["Chuẩn hóa đỉnh biên độ\n(trần khuếch đại 10x)"]
    NORM --> PAD["Đệm im lặng 200 ms\nở đầu và cuối clip"]
    PAD --> WAV["Đóng gói WAV PCM 16-bit\n(<= 2 MB, kèm nghe lại RAM)"]
    WAV --> WHISPER["Whisper Large v3 Turbo\n(vi, vad_filter, initial_prompt)"]
```

2. **Chuẩn hóa động từ khẩu ngữ trong ghi chú (`note-normalizer.ts`):** Nhằm giúp ghi chú gọn gàng, lịch sự khi đưa vào báo cáo tài chính mà không mất nghĩa gốc, mô-đun này chuyển các động từ khẩu ngữ đầu cụm (ví dụ `"Đá phở"` thành `"Ăn phở"`, `"Quất ly cafe"` thành `"Uống cà phê"`, `"Chén cơm tấm"` thành `"Ăn cơm tấm"`), đồng thời giữ danh sách bảo vệ để không làm biến dạng các cụm tiếng Việt chuẩn như `"Uống trà đá"` hay `"Đá banh với bạn"`.
3. **Chuẩn hóa thứ trong tuần tiếng Việt (`date-normalizer.ts` và `pipeline-rules.ts`):** Khi kiểm thử trên thiết bị Android thật với câu `"Hôm thứ năm này tôi ăn phở hết 50 ngàn"`, mô hình nhận dạng và trích xuất đúng tiền, loại, danh mục và ghi chú, nhưng ngày giao dịch rơi vào trạng thái chưa xác định. Nhóm đã bổ sung bộ giải thứ trong tuần (`thứ hai/2/t2` đến `chủ nhật/cn`) đặt trước nhánh `VAGUE_PAST_PATTERNS`, xử lý đầy đủ `tuần trước`, `tuần rồi`, `tuần này`, `này` và `vừa rồi` theo múi giờ `Asia/Ho_Chi_Minh`, đồng thời vẫn chặn các thứ chưa tới ở tương lai (`FUTURE_DATE_BLOCKED`). Ngoài ra, vì LLM không biết ngày hiện tại nên có thể gắn cờ `AMBIGUOUS_DATE`; trong `applyDeterministicRules`, nếu server đã giải được ngày chính xác (`dateStatus = "exact"`) và có đủ số tiền cùng loại giao dịch, hệ thống tự nâng kết quả về `extract` (`ready_for_review`).
4. **Định dạng số tiền dấu chấm phân cách phần ngàn và nhãn `VND` (`src/lib/format/currency.ts`):** Để tránh sự khác biệt dấu `,` hoặc `.` giữa các thiết bị có ngôn ngữ hệ điều hành khác nhau, mô-đun dùng chung bốn hàm thuần TypeScript (`formatVndNumber`, `formatVndInput`, `formatVnd`, `parseVndInput`). Toàn bộ ô nhập số tiền trên năm thành phần giao diện (`VoiceExpenseWorkbench`, `TransactionsManager`, `BudgetsManager`, `ReportsDashboard`, `UserStudyWorkbench`) được nâng cấp sang `type="text" inputMode="numeric"` tự động chèn dấu chấm phần ngàn (ví dụ `50.000 VND`, `500.000 VND`) trong khi vẫn chuyển đổi về số nguyên dương an toàn trước khi gửi API.
5. **Kiểm soát chất lượng âm thanh, thời lượng container và dự phòng nhập chữ (PR #17):** Ở phía client, `audio-processor.ts` phân tích độ lớn theo khung (nền ồn, biên độ giọng, SNR, clipping), tự động bỏ qua bước khuếch đại khi môi trường quá ồn và hiển thị cảnh báo trực tiếp khi micro quá nhỏ hoặc rè tiếng, đồng thời tự mở ô nhập câu chữ dự phòng khi gặp lỗi pipeline hoặc `503 PROVIDER_QUOTA_EXCEEDED`. Ở phía máy chủ, `audio-duration.ts` đọc trực tiếp thời lượng thật từ container WAV, MP4, OGG và WebM (tự quét `Cluster/Block` khi WebM của `MediaRecorder` thiếu `Info/Duration`), ưu tiên giá trị máy chủ thay vì tin `client_duration_ms` (`INV-09`).
6. **Tối ưu độ trễ dưới 5 giây, mở rộng phương ngữ ba miền và khôi phục âm vị "Ý bạn là: ...":** Ở tầng thu âm di động, ứng dụng tắt hoàn toàn yêu cầu xem trước ngầm `/api/ai/stt-preview` và tắt `SpeechRecognition` song song trên Android/iOS (chỉ giữ trên trình duyệt PC/Desktop) nhằm triệt tiêu tranh chấp micro phần cứng trên Android, rút ngắn warm-up micro còn `180 ms` và đuôi dừng còn `100 ms`, bổ sung khử lệch DC, khuếch đại có trần `2,5x` khi môi trường ồn mà tín hiệu quá nhỏ (`isTooNoisy` và `peak < 0,25`) và cắt khoảng lặng thừa kẹp an toàn trong `[850 ms, 9.950 ms]`. Ở tầng máy chủ, `src/proxy.ts` loại trừ `/api/*` khỏi `matcher` để Route Handler xác thực nhẹ một lớp qua `getServerUserOnlyContext()`, chạy song song xác thực với đọc dữ liệu và tải danh mục trên `parse-voice`, `parse-text` cùng `confirm`, giới hạn `max_tokens = 220` (`PROMPT_VERSION = v1.1`, `SCHEMA_VERSION = v1.1`) kèm 4 few-shots tinh gọn và đẩy thao tác ghi `ai_logs` (kèm `initial_category_source` và `has_suggestion`) ra sau phản hồi HTTP qua `after()`. Song song đó, migration `0006` (đồng bộ với `0002_seed_defaults.sql`) mở rộng bảng ánh xạ lên `250` quy tắc mặc định (khắc phục các biến thể `"xăng"`, `"bơm xăng"`, `"Petrolimex"`, `"PVOIL"` về `Di chuyển` nhưng giữ `"xăng đan"` ở `Mua sắm`); các câu ngắn thiếu tiền như `"Đổ xăng"` mở thẳng vào phiếu nháp với danh mục điền sẵn, tự đặt con trỏ vào ô số tiền kèm dãy chip mệnh giá nhanh (`20k` đến `500k`), còn thanh gợi ý `"Ý bạn là: ..."` đi qua bộ lọc tất định `filterTranscriptSuggestion` và cho phép chuyển `0 ms` trên RAM giữa bản đã khôi phục lỗi âm vị và bản gốc `rawAlternative`.

## 4.3. Hiện thực PWA ngoại tuyến, chức năng đủ dùng và cổng nghiên cứu

Ứng dụng dùng quy ước `src/proxy.ts` của Next.js 16 để đồng bộ cookie phiên SSR bằng `getClaims()` và bảo vệ các đường dẫn `/app/*` cùng `/admin`. Service Worker (`public/sw.js`) chỉ lưu đệm tài nguyên khung tĩnh (`/offline`, `manifest.webmanifest`, biểu tượng và `/_next/static/*`), chủ động bỏ qua `/api/`, `/admin`, `/login`, `/auth`, `/research`, đường dẫn ký và dữ liệu âm thanh. Khi thiết bị mất mạng hoàn toàn, bản nháp câu chữ được lưu cục bộ tại IndexedDB với hạn tối đa `24 giờ` và chỉ gửi lại khi người dùng chủ động nhấn nút.

Bốn nhóm chức năng đủ dùng cùng phân hệ quản trị và nghiên cứu đã được hoàn thiện đồng bộ gồm: `/app/voice`, `/app/transactions`, `/app/budgets`, `/app/reports`, `/app/categories`, `/admin`, `/app/study` (khảo sát AB/BA RQ3), `/research` và `/research/withdraw` (hiện đang khóa an toàn bởi biến môi trường `RESEARCH_COLLECTION_ENABLED=false`). Hình 4.2 trình bày sơ đồ triển khai vật lý của toàn hệ thống trên bốn nút hạ tầng miễn phí (`0 VNĐ/tháng`, không gắn thẻ thanh toán). Bảng 4.2 liệt kê danh sách ảnh chụp màn hình thực tế cần bổ sung khi đóng gói bản nộp Word cuối cùng.

| STT | Nội dung ảnh minh chứng | Thiết bị / Nguồn | Trạng thái |
|---|---|---|---|
| 1 | Trang tắt AI Training opt-out trên Vercel Hobby (`S-04`) | Vercel Dashboard | Đã có (`docs/Ảnh minh chứng/Tắt data_preference trên vercel.jpg`) |
| 2 | Trang gói Cloudflare Workers AI Free (không thẻ, `10.000 Neurons/ngày`) | Cloudflare Dashboard | Đã có (`docs/Ảnh minh chứng/Clouflare_worker_ai_free.jpg`) |
| 3 | Giao diện `/app/voice` ghi âm WAV `16 kHz`, thanh âm lượng và bản nháp `50.000 VND` | Android Chrome thật | `[DATA: CHỤP BỔ SUNG]` |
| 4 | Giao diện từ chối nhiều giao dịch (`reject`) và hỏi làm rõ `"đổ 2 lít xăng"` (`clarify`) | Android Chrome thật | `[DATA: CHỤP BỔ SUNG]` |
| 5 | Giao diện `/app/transactions`, `/app/budgets` (80%/100%), `/app/reports` | Android Chrome thật | `[DATA: CHỤP BỔ SUNG]` |
| 6 | Giao diện `/admin` (`ai_logs` sạch PII, không có giao dịch cá nhân) | PC Chrome / Edge | `[DATA: CHỤP BỔ SUNG]` |

## 4.4. Kết quả kiểm thử phần mềm toàn diện

Quá trình kiểm thử tuân thủ chặt cổng xác minh bắt buộc (`INV-11`) qua bốn tầng độc lập minh họa ở Hình 4.3: kiểm thử đơn vị và biên dịch tĩnh, kiểm thử bảo mật và RLS trực tiếp trên Supabase thật, kiểm thử tích hợp HTTP API cục bộ lẫn trên Production `sin1`, và kiểm thử thiết bị thật.

Trước hết, Bảng 4.3 tổng hợp kết quả kiểm tra quy chuẩn mã nguồn, kiểu tĩnh, kiểm thử đơn vị (Vitest) và đóng gói production đến ngày 01/01/2027.

| Tầng kiểm thử tự động | Lệnh thực thi | Kết quả xác minh thực tế |
|---|---|---|
| Quy chuẩn mã nguồn | `npm run lint` | Exit `0`, `0` lỗi, `0` cảnh báo trên toàn bộ mã nguồn dự án |
| Kiểm tra kiểu tĩnh TypeScript | `npm run typecheck` | Exit `0`, `0` lỗi (`next typegen && tsc --noEmit`) |
| Kiểm thử đơn vị (Unit test) | `npm run test` (Vitest `5.1.2`) | Exit `0`, **27/27 tệp, 131/131 ca kiểm thử PASS** (bao gồm `phonetic-restorer`, `audio-processor`, `audio-duration`, tích hợp Route Handler `parse-voice`, `cloudflare-providers`, `live-speech-preview`, `icon-catalog`, `money-normalizer`, `date-normalizer`, `pipeline-rules`, `note-normalizer`, `category-mapper`, `currency`, `csv-exporter`, `budget-calculator`, `audio-validator`, `offline-drafts`) |
| Đóng gói production | `npm run build` | Exit `0`, biên dịch sạch `38` route (Next.js `16.5.3` Turbopack) |

Tiếp theo, Bảng 4.4 tóm tắt kết quả kiểm thử bảo mật và quyền riêng tư đối chiếu theo bảy mã kiểm tra `SEC-01` đến `SEC-07`. Toàn bộ kiểm tra thực thi trên hai tài khoản người dùng thường và một tài khoản quản trị tạm (đã dọn sạch sau khi chạy) thông qua `npm run verify:security` và rà soát bundle tĩnh sau build.

| Mã bảo mật | Kịch bản kiểm thử | Kết quả thực tế |
|---|---|---|
| `SEC-01` | Cô lập chéo `transactions`, `budgets`, `categories` giữa User A và User B qua JWT và RLS | PASS (chặn đọc/sửa/xóa trái phép) |
| `SEC-02` | Giả mạo `user_id` của người dùng khác trong body request | PASS (server lấy `user_id` từ phiên JWT) |
| `SEC-03` | Tài khoản thường truy cập `/admin` hoặc gọi `/api/admin/*` | PASS (`HTTP 403 FORBIDDEN`) |
| `SEC-04` | Tài khoản Admin truy vấn giao dịch cá nhân của User A | PASS (bị RLS chặn) |
| `SEC-05` | Quét `.next/static` tìm khóa `SUPABASE_SERVICE_ROLE_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | PASS (`0` khớp) |
| `SEC-06` | Kiểm tra cấu trúc bảng `ai_logs` không chứa audio, transcript, email hay signed URL | PASS (19/19 kiểm tra `verify:security` PASS) |
| `SEC-07` | Kiểm tra 2 bucket `app-audio` và `research-audio` ở trạng thái private | PASS (`public = false`) |

Bên cạnh môi trường cục bộ (`npm run verify:e2e`: `16/16` PASS), hệ thống đã được kiểm thử tích hợp đầu-cuối trực tiếp trên môi trường Production `https://smart-wallet-td.vercel.app` (vùng `sin1`, `Node.js 24.x`). Bảng 4.5 ghi nhận các kết quả đo thực tế trên Production.

| Nhóm kiểm thử trên Production | Điểm cuối / Kịch bản | Kết quả thực tế |
|---|---|---|
| Sức khỏe cấu hình và biên bảo mật | `GET /api/health`, `/`, `/login`, `/offline`, `/manifest.webmanifest`, `/sw.js` | `HTTP 200`; `supabaseConfigured`, `supabaseAdminConfigured`, `cloudflareConfigured` đều `true`; đủ header `X-Frame-Options: DENY`, `nosniff`, `/sw.js` `no-store` |
| Phân quyền và khóa nghiên cứu | Không cookie (`401`); user gọi `/api/admin/*` (`403`); `/api/research/status` | Toàn bộ PASS; `enabled: false`, `POST /api/research/session` và `/submit` trả `503` |
| Chặn tệp âm thanh giả mạo (`INV-09`) | `POST /api/ai/parse-voice` tệp văn bản đổi đuôi `.webm` | `HTTP 400`, mã `INVALID_AUDIO_MIME` |
| Pipeline AI thật (`parse-text` & `parse-voice`) | `"Sáng nay đá tô phở hết 45 ngàn"` và tệp thật `test1.m4a` | `parse-text`: `HTTP 200`, `2.823 ms`, `45.000`, `Ăn uống`, `note: "Ăn phở sáng"`; `parse-voice`: `HTTP 200`, `3.910 ms` (`stt: 1.516 ms`, `llm: 2.340 ms`), `"Sáng nay ăn bún hết bốn mươi lăm ngàn."` |
| Thứ trong tuần trên Production (`dpl_BzxtSuBj...`) | `"Hôm thứ năm này tôi ăn phở hết 50 ngàn"` và `"Thứ năm tuần trước mua cà phê 35k"` | Cả hai `PASS`: `outcome = extract`, `reason = OK`, lần lượt `date = 2026-12-24` (`50.000`) và `2026-12-17` (`35.000`) |
| Idempotency & xuất CSV (`INV-04`, `D-14`) | Confirm 2 lần cùng `request_id` (ghi chú `=SUM(A1:A2)`) & tải CSV | Lần 1 `201` (`replay = false`), lần 2 `200` (`replay = true`); CSV có 3 byte UTF-8 BOM và escape `'=SUM(A1:A2)` |
| Bền vững `research` schema (`0004`) | `POST /api/study/log` (`trial` và `survey`) + kiểm tra quyền `anon`/`authenticated` | `HTTP 201`, `persistedToDb: true`; `anon` bị chặn `401/42501`, `authenticated` bị chặn `403/42501` |

Đối với ma trận kiểm thử thiết bị thật phục vụ Gate 4 (liên kết [DEVICE_TEST_LOG.md](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/DEVICE_TEST_LOG.md)), Bảng 4.6 ghi nhận trung thực trạng thái hiện hành giữa máy Android của tác giả, máy Android thứ hai dự kiến mượn và iPhone thật chưa kiểm chứng (`D-03`).

| Hạng mục kiểm thử thiết bị thật | Android Chrome (Máy 1, tác giả) | Android Chrome (Máy 2, mượn) | iPhone Safari Tab | iPhone PWA Home Screen | PC Admin |
|---|---|---|---|---|---|
| Cài đặt lối tắt PWA / mở standalone | PASS (`Redmi Note 15 5G`, `Xiaomi HyperOS 4.0.9.0`, `Chrome 159.0.8154.112`, gồm bộ icon PWA mới) | `[DATA: GATE 4]` | `NEEDS REAL IPHONE VERIFICATION` | `NEEDS REAL IPHONE VERIFICATION` | N/A |
| Cấp quyền micro và ghi âm câu tiếng Việt thật | PASS (`audio/wav` 16 kHz mono; `ai_logs` `n = 41` voice hợp lệ, TB `5,24 s`, `p50 = 4,77 s`, `p95 = 7,80 s`) | `[DATA: GATE 4]` | `NEEDS REAL IPHONE VERIFICATION` | `NEEDS REAL IPHONE VERIFICATION` | N/A |
| Từ chối quyền, khóa màn hình, mất mạng IndexedDB, CSV | PASS (kiểm thử trực tiếp trên `Redmi Note 15 5G` ngày 31/12/2026) | N/A | `NEEDS REAL IPHONE VERIFICATION` | `NEEDS REAL IPHONE VERIFICATION` | N/A |
| Quản trị `ai_logs` và chặn user thường `403` | N/A | N/A | N/A | N/A | PASS (`Acer Nitro AN515-55`, `Windows 11 Pro`; CRUD, mapping, `ai_logs` sạch PII; `403` E2E `16/16`) |

Như vậy, toàn bộ tầng kiểm thử tự động, bảo mật dữ liệu, tích hợp Production và kiểm thử thiết bị thật trên Android Máy 1 cùng PC Admin đã vượt qua các tiêu chí bắt buộc (`31/12/2026`). Trạng thái máy Android thứ hai dự kiến mượn và kiểm thử iPhone thật (`D-03`) vẫn được giữ minh bạch ở trạng thái chờ xác minh thực tế.
