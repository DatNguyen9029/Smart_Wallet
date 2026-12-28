# Kế hoạch Triển khai: Nâng cấp UI/UX, Xuất CSV Chỉnh chu, Icon Danh mục, Kéo thả Mượt & Ghi âm Thời gian thực

> **Dự án:** Ví Thông Minh (Smart Wallet) — Cross-platform PWA  
> **Nhánh triển khai:** `feat/ui-ux-csv-icons-realtime-voice` (tách từ `main` theo quy tắc `GEMINI.md`)  
> **Ngày lập kế hoạch:** 26/12/2026  
> **Nguyên tắc nền tảng:** Tuân thủ nghiêm ngặt `AGENTS.md`, `DECISION_REGISTER.md` (`INV-01..INV-11`, `D-06`, `D-08`, `D-12`, `D-14`, `P-01`, `P-02`). Không cài thêm npm dependency mới (`D-06`), ngân sách giữ nguyên **0 VNĐ/tháng** (`D-12`).

---

## 1. Mục tiêu tổng thể

Nâng cấp toàn diện trải nghiệm người dùng cho ứng dụng Ví Thông Minh theo 5 trụ cột:

1. **Bộ icon danh mục trực quan (`Category Icons`):** Gán icon Lucide đồng bộ cho 12 danh mục mặc định và cung cấp **bộ chọn icon 34 biểu tượng** (lọc theo nhóm, gợi ý tự động theo tên tiếng Việt) khi người dùng/admin tạo hoặc sửa danh mục cá nhân/mặc định; hiển thị nhất quán trên mọi màn hình (Nói AI, Giao dịch, Ngân sách, Báo cáo Donut, Danh mục & Mapping, Admin).
2. **Kéo thả mượt mà & thẩm mỹ (`Drag & Drop`):**
   - Kéo thả sắp xếp thứ tự danh mục (1:1 theo ngón tay/chuột, nhấc nổi có độ nghiêng nhẹ `0.6deg`, mở khe thả nét đứt, hoạt ảnh hạ cánh `t-reorder-land`), lưu thứ tự riêng theo từng user qua `public.user_category_preferences` (RLS) kèm fallback `localStorage`.
   - Bottom sheet kéo để đóng (`DraggableBottomSheet`) có đàn hồi rubber-band và nhận diện vuốt nhanh (`v > 0.6 px/ms` hoặc vượt ngưỡng `30%`).
   - Vùng kéo thả file ghi âm (`AudioFileDropzone`) cho `.wav/.m4a/.mp4/.webm/.ogg` ≤ 2 MB với thanh tiến trình mượt và dấu tích hoàn thành.
3. **Ghi âm theo thời gian thực (`Real-Time Live Voice Preview`):** Người dùng nói tới đâu hiện chữ tới đó bằng cơ chế **2 lớp** (xem mục 3), kết hợp **sóng âm 16 cột trực tiếp** (`AnalyserNode.getByteFrequencyData()`) và hiệu ứng chữ hiện dần mềm mại (`.t-stream-w`), trong khi **Cloudflare Workers AI Whisper** (`@cf/openai/whisper-large-v3-turbo`) vẫn là STT chuẩn có thẩm quyền (`D-08`, `P-01`).
4. **Xuất file `.csv` chỉnh chu chuẩn kế toán (`Enhanced CSV Export`):** Giữ nguyên `UTF-8 BOM` ở 3 byte đầu (`EF BB BF`) và chống `CSV Formula Injection` mở rộng (`D-14`), bổ sung chế độ **Báo cáo chỉnh chu** (metadata, tổng hợp nhanh tách biệt giao dịch chưa rõ ngày `INV-03`, phân bổ chi theo danh mục, bảng chi tiết 12 cột và dòng tổng cộng số nguyên tĩnh không dùng công thức Excel) và chế độ **Bảng phẳng**, tùy chọn lọc phạm vi/loại/trạng thái ngày, chọn dấu phân cách `,` hoặc `;`, cùng Bottom Sheet xem trước thông số trước khi tải.
5. **Hoàn thiện UI/UX đồng bộ bằng `transitions-dev`:** Bổ sung bộ motion token và primitive CSS chuẩn (`SlidingTabs`, `DraggableBottomSheet`, `ToastBanner`, `AnimatedSuccessCheck`, `t-think`, `t-input.is-shaking`), tôn trọng `@media (prefers-reduced-motion: reduce)` trên mọi màn hình (Nói AI, Giao dịch nhóm theo ngày, Ngân sách có tổng quan & mốc 80%, Báo cáo, Đăng nhập, Thanh điều hướng safe-area, Admin).

---

## 2. Ma trận tuân thủ Bất biến & Quyết định khóa (`DECISION_REGISTER.md`)

| Mã | Yêu cầu khóa | Cách kế hoạch này tuân thủ |
|---|---|---|
| `INV-01` | Human-in-the-loop bắt buộc | Live voice preview chỉ hiển thị bản nháp xem trước, **không bao giờ** tự lưu vào `transactions` khi người dùng chưa xác nhận. |
| `INV-02` | Số tiền nguyên dương VND | Dòng tổng cộng CSV và báo cáo chỉ tính số nguyên VND, không dùng công thức Excel động. |
| `INV-03` | Chuẩn hóa ngày phía server & cô lập `unknown` | Báo cáo CSV tách riêng thống kê `Chưa xác định ngày`, không cộng vào tổng tháng hay phân bổ chi tiêu. |
| `INV-04` | Idempotency `request_id` | Luồng xác nhận lưu bản nháp AI không thay đổi, giữ nguyên `request_id`. |
| `INV-05` | Cô lập dữ liệu bằng RLS | Bảng mới `public.user_category_preferences` bật RLS (`user_id = auth.uid()`). CSV chỉ xuất qua RLS của user đang đăng nhập. |
| `INV-06` | Quyền Admin phía server | Admin cập nhật icon danh mục mặc định đi qua `/api/admin/categories` có `requireAdminClient()`. User thường không thể sửa danh mục mặc định. |
| `INV-07` | Sạch PII/audio/transcript trong `ai_logs` và log | Endpoint `/api/ai/stt-preview` **không ghi** `ai_logs` (bảo toàn số liệu đánh giá luận văn) và **không `console.log`** audio hay transcript. |
| `INV-08` | Offline PWA an toàn | Không thay đổi phạm vi cache của Service Worker; vẫn giữ nguyên cơ chế lưu draft câu chữ IndexedDB. |
| `INV-09` | Audio ≤ 2 MB & kiểm tra magic bytes 2 lớp | Cả `AudioFileDropzone` lẫn `/api/ai/stt-preview` đều giới hạn ≤ 2 MB và kiểm tra magic bytes bằng `validateAudioUpload()`. |
| `INV-10` | Trung thực học thuật | Số liệu thực nghiệm `ai_logs` không bị nhiễu bởi request xem trước thời gian thực. |
| `INV-11` | Cổng xác minh bắt buộc | Sau khi triển khai sẽ chạy đầy đủ `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, đọc toàn bộ log đầu ra và kiểm tra giao diện bằng trình duyệt. |
| `D-06` | Khóa dependency | **0 gói npm mới.** Tái sử dụng `lucide-react@1.96.0`, `zod@4.6.7`, `recharts@3.11.3`, `tailwindcss@4.3.5`, `next@16.5.3`. |
| `D-08` | Không dùng Web Speech API làm STT chính | `SpeechRecognition` (nếu trình duyệt hỗ trợ) chỉ đóng vai trò **xem trước trực tiếp (live preview)** khi đang thu âm. Bản ghi cuối cùng **luôn** gửi lên Cloudflare Workers AI Whisper (`/api/ai/parse-voice`) làm STT chính. Có fallback snapshot Whisper (`/api/ai/stt-preview`) cho trình duyệt không có Web Speech API. |
| `D-12` | Ngân sách 0 VNĐ/tháng | Toàn bộ tính năng mới dùng Web APIs miễn phí + `Cloudflare Workers AI Free` hiện có (giới hạn tối đa 1 snapshot preview khi fallback để tiết kiệm Neurons). |
| `D-14` | Xuất CSV an toàn | 3 byte đầu tiên luôn là `EF BB BF` (UTF-8 BOM); thoát cả các tiền tố `=`, `+`, `-`, `@`, `\t`, `\r` **lẫn khoảng trắng đứng trước ký tự công thức** (ví dụ `" =SUM(A1)"` → `"' =SUM(A1)"`); không xuất `sep=,` trước BOM; không dùng công thức Excel. |
| `P-01` / `P-02` | Model AI đã khóa | Giữ nguyên `@cf/openai/whisper-large-v3-turbo` và `@cf/meta/llama-3.3-70b-instruct-fp8-fast`. |

---

## 3. Kiến trúc kỹ thuật (Sơ đồ Mermaid)

### 3.1. Pipeline ghi âm thời gian thực 2 lớp (tuân thủ `D-08` & `P-01`)

```mermaid
flowchart TD
    U["Người dùng nhấn 'Bấm nói'"] --> G["getUserMedia() + MediaRecorder"]
    G --> W["AudioContext + AnalyserNode (Sóng âm 16 cột)"]
    G --> L{"Trình duyệt hỗ trợ<br/>SpeechRecognition (vi-VN)?"}
    L -- "Có" --> SR["Lớp xem trước trực tiếp<br/>(Web Speech API: final + interim)"]
    L -- "Không / audio-capture" --> PCM["Fallback: LivePcmSampler<br/>(1 snapshot ~3.5s khi có tiếng)"]
    PCM --> STTP["POST /api/ai/stt-preview<br/>(Không ghi ai_logs, INV-07/INV-09)"]
    SR --> UI["Hộp Transcript trực tiếp<br/>(.t-stream-w + con trỏ nhấp nháy)"]
    STTP --> UI
    G --> S["Người dùng dừng ghi (tail 350ms)"]
    S --> WAV["prepareAudioForStt()<br/>(WAV 16 kHz mono + chuẩn hóa + pad 200ms)"]
    WAV --> MAIN["POST /api/ai/parse-voice<br/>(STT chính: Cloudflare Whisper + LLM + Rules)"]
    MAIN -- "Thành công" --> DRAFT["Bản nháp chờ xác nhận (INV-01)"]
    MAIN -- "Im lặng/STT rỗng & có liveText >= 2 ký tự" --> FB["Khôi phục qua POST /api/ai/parse-text<br/>(kèm thông báo rõ cho người dùng)"]
    FB --> DRAFT
```

### 3.2. Icon danh mục & Thứ tự kéo thả (Tương thích ngược trước khi chạy migration `0005`)

```mermaid
flowchart LR
    UI["Trang Danh mục / Giao dịch /<br/>Ngân sách / Báo cáo / Nói AI"] --> API["Route Handlers<br/>(/api/categories, /reorder, ...)"]
    API --> CHK{"isMissingSchemaFeatureError()?<br/>(42703 / 42P01 / PGRST204 / PGRST205)"}
    CHK -- "Đã chạy migration 0005" --> DB["public.categories.icon +<br/>public.user_category_preferences"]
    CHK -- "Chưa chạy migration 0005" --> SAFE["Fallback an toàn:<br/>resolveCategoryIconKey() + localStorage"]
    DB --> BADGE["CategoryIconBadge +<br/>SortableCategoryList"]
    SAFE --> BADGE
```

---

## 4. Thay đổi chi tiết theo từng thành phần

### 4.1. Motion Tokens & Shared UI Components (`transitions-dev`)
- **`[MODIFY]` `src/app/globals.css`**: Bổ sung biến `:root` chuẩn từ `transitions-dev` (`--duration-*`, `--ease-*`, `--reorder-*`, `--sheet-*`, `--stream-*`, `--tabs-*`, `--dropzone-*`, `--check-*`, `--toast-*`, `--think-*`, `--shake-*`, `--rows-*`), các class `.t-tabs`, `.t-sheet`, `.t-reorder`, `.t-dropzone`, `.t-stream-w`, `.t-success-check`, `.t-toast`, `.t-think`, `.t-input.is-shaking`, sóng âm micro và nền ambient nhẹ ở đầu trang. Giữ nguyên toàn bộ guard `@media (prefers-reduced-motion: reduce)`.
- **`[NEW]` `src/components/ui/SlidingTabs.tsx`**: Segmented control hỗ trợ bàn phím (`role="tablist"`), pill trượt mượt dựa trên `offsetLeft`/`offsetWidth`, vẽ vị trí lần đầu/resize không animation để tránh nhảy từ 0.
- **`[NEW]` `src/components/ui/DraggableBottomSheet.tsx`**: Bottom sheet kéo thả đóng theo tay 1:1 tại thanh header/handle (`touch-action: none` chỉ đặt ở thanh kéo để nội dung cuộn tự nhiên trên mobile), đàn hồi rubber-band khi kéo lên, đóng khi kéo quá 30% hoặc hất nhanh (`> 0.6 px/ms`), hỗ trợ phím `Escape` và khôi phục focus.
- **`[NEW]` `src/components/ui/ToastBanner.tsx`**: Thông báo nổi phía trên bottom nav (`.t-toast.is-open`) với 3 mức `success | error | info` và tự ẩn.
- **`[NEW]` `src/components/ui/AnimatedSuccessCheck.tsx`**: Icon tick vẽ nét SVG (`.t-success-check`) đo `getTotalLength()` hoặc `stroke-dasharray` chuẩn.

### 4.2. Migration SQL `0005`, Hệ thống Icon Danh mục & Kéo thả sắp xếp
- **`[NEW]` `supabase/migrations/0005_category_icons_and_order.sql`**:
  - Idempotent thêm cột `icon TEXT NULL` vào `public.categories` kèm `CHECK (icon IS NULL OR char_length(trim(icon)) BETWEEN 1 AND 40)`.
  - Backfill icon cho 12 danh mục mặc định (`utensils`, `car`, `shopping-bag`, `zap`, `home`, `heart-pulse`, `graduation-cap`, `film`, `wallet`, `banknote`, `gift`, `piggy-bank`).
  - Tạo bảng `public.user_category_preferences (user_id, category_id, sort_order, updated_at)` có khóa chính kép, trigger `set_updated_at()`, bật RLS chỉ cho phép user đọc/ghi bản ghi của chính mình, cấp `GRANT` cho `authenticated, service_role` và thu hồi của `anon`.
- **`[NEW]` `src/lib/supabase/schema-compat.ts`**: Helper `isMissingSchemaFeatureError()` phát hiện mã lỗi `42703`, `42P01`, `PGRST204`, `PGRST205` để app không bị lỗi 500 trước khi migration `0005` được chạy trên Supabase.
- **`[NEW]` `src/lib/categories/icon-catalog.ts`** & **`src/lib/categories/__tests__/icon-catalog.test.ts`**: Danh mục 34 icon từ `lucide-react@1.96.0` (phân nhóm `Chi tiêu`, `Đời sống`, `Thu nhập`), bảng màu nền pastel, map mặc định theo tên danh mục, hàm `resolveCategoryIconKey()`, `suggestCategoryIconFromName()`, `sortCategoriesWithOrder()`.
- **`[NEW]` `src/components/categories/CategoryIconBadge.tsx`**: Huy hiệu icon bo góc mềm với 4 kích thước `xs | sm | md | lg`.
- **`[NEW]` `src/components/categories/CategoryIconPicker.tsx`**: Lưới chọn icon trực quan khi tạo/sửa danh mục (kèm xem trước trực tiếp, lọc nhóm, nút gợi ý theo tên).
- **`[NEW]` `src/components/categories/CategorySelector.tsx`**: Bộ chọn danh mục kèm icon trực quan dùng trong form Giao dịch, Bản nháp AI, Ngân sách và Mapping.
- **`[NEW]` `src/components/categories/SortableCategoryList.tsx`**: Danh sách kéo thả pointer-driven (`transitions-dev` `37-to-do-reorder`), tay cầm `GripVertical` riêng (`touch-action: none`), khe thả nét đứt, hoạt ảnh `t-reorder-land` và nút mũi tên Lên/Xuống cho bàn phím/accessibility.
- **`[NEW]` `src/app/api/categories/reorder/route.ts`**: `PATCH` xác thực `ordered_ids` (UUID[]), lưu vào `public.user_category_preferences` qua RLS (trả `{ persisted: "database" | "local_only" }` nếu chưa chạy migration).
- **`[MODIFY]`** Các Route Handlers & Server Pages:
  - `src/app/api/categories/route.ts`, `src/app/api/categories/[id]/route.ts`, `src/app/api/admin/categories/route.ts`
  - `src/app/api/transactions/route.ts`, `src/app/api/budgets/route.ts`, `src/app/api/reports/summary/route.ts`, `src/app/api/mappings/route.ts`
  - `src/lib/rules/report-calculator.ts`, `src/lib/rules/budget-calculator.ts`, `src/components/reports/chart-palette.ts`
  - `src/app/app/voice/page.tsx`, `src/app/app/transactions/page.tsx`, `src/app/app/budgets/page.tsx`
- **`[MODIFY]` `src/components/categories/CategoriesAndMappingsManager.tsx`**: Tích hợp `SlidingTabs`, bộ lọc Tất cả/Chi/Thu, `SortableCategoryList` đồng bộ server + `localStorage`, `DraggableBottomSheet` thêm/sửa danh mục kèm `CategoryIconPicker`, và tab Mapping có icon + tìm kiếm.

### 4.3. Nâng cấp Xuất CSV Chỉnh chu & Export Bottom Sheet
- **`[MODIFY]` `src/lib/rules/csv-exporter.ts`** & **`src/lib/rules/__tests__/csv-exporter.test.ts`**:
  - Giữ tương thích ngược 100% với chữ ký `buildTransactionsCsv(rows, options?)`.
  - Siết chặt `escapeCsvFormulaCell()` (bao gồm khoảng trắng đầu dòng trước `=`, `+`, `-`, `@`).
  - Hỗ trợ dấu phân cách `,` (chuẩn quốc tế) hoặc `;` (Excel locale VN/EU).
  - Bảng chi tiết 12 cột: `STT`, `Ngày`, `Thứ`, `Trạng thái ngày`, `Loại`, `Danh mục`, `Thu (VND)`, `Chi (VND)`, `Số tiền (VND)`, `Nguồn nhập`, `Nguồn phân loại`, `Ghi chú`.
  - Chế độ `"report"` (mặc định): Tiêu đề & metadata báo cáo → Tổng hợp nhanh (cô lập giao dịch `unknown`) → Phân bổ chi tiêu theo danh mục (kèm %) → Chi tiết giao dịch → Dòng tổng cộng số nguyên tĩnh (không công thức Excel).
  - Chế độ `"raw"`: Bảng phẳng gọn nhẹ phục vụ nhập lại vào Excel/Pandas.
- **`[MODIFY]` `src/app/api/reports/export-csv/route.ts`**: Validate Zod cho `scope` (`month | range | all`), `month`, `from`, `to`, `type`, `category_id`, `date_status`, `format` (`report | raw`), `delimiter` (`comma | semicolon`). Giữ nguyên hành vi mặc định khi gọi `?month=YYYY-MM` để tương thích `scripts/verify-api-e2e.mjs`.
- **`[NEW]` `src/components/reports/CsvExportSheet.tsx`**: Bottom sheet cấu hình xuất CSV trực quan, xem trước tên file & cấu trúc các mục, cam kết bảo mật (`UTF-8 BOM`, `Chống Formula Injection`, `RLS cá nhân`), tải file qua `fetch` + `Blob` kèm trạng thái loading/lỗi/thành công.

### 4.4. Ghi âm Thời gian thực, Sóng âm & Audio Dropzone
- **`[NEW]` `src/lib/pwa/live-speech-preview.ts`** & **`src/lib/pwa/__tests__/live-speech-preview.test.ts`**: Wrapper strict TypeScript (không dùng `any`) cho `SpeechRecognition`/`webkitSpeechRecognition`, tự khởi động lại khi trình duyệt ngắt sớm giữa chừng, tự chuyển sang fallback chunk khi `audio-capture`/`not-allowed`, dọn sạch tài nguyên khi dừng/hủy.
- **`[NEW]` `src/lib/pwa/live-pcm-sampler.ts`**: Thu mẫu PCM mono từ `AudioContext` đang ghi để đóng gói tối đa 1 snapshot WAV 16 kHz (mốc ~3,5s kể từ lúc bắt đầu ghi) khi trình duyệt không hỗ trợ Web Speech API.
- **`[NEW]` `src/app/api/ai/stt-preview/route.ts`**: `POST` xác thực JWT, kiểm tra audio qua `validateAudioUpload()`, gọi `CloudflareSTTProvider.transcribe()`, trả `{ transcript, latencyMs }`, **không ghi `ai_logs`**.
- **`[NEW]` `src/components/voice/AudioFileDropzone.tsx`**: Vùng kéo thả file ghi âm chuẩn `51-file-dropzone`, kiểm tra định dạng & ≤ 2 MB phía client rồi chuyển vào `submitVoiceBlob()`.
- **`[MODIFY]` `src/components/voice/VoiceExpenseWorkbench.tsx`**: Tích hợp `SlidingTabs`, vòng xung pulse đồng tâm + sóng âm 16 cột trực tiếp, hộp transcript thời gian thực (toggle bật/tắt lưu `localStorage`, `.t-stream-w`, badge nguồn preview), dòng trạng thái AI `t-think`, chip câu mẫu nhanh, `AudioFileDropzone`, `CategorySelector` trong bản nháp và `AnimatedSuccessCheck` khi lưu xong.

### 4.5. Đồng bộ UI/UX trên các màn hình còn lại
- **`[MODIFY]` `src/components/layout/AppShellNav.tsx`**: Kính mờ tinh tế, padding safe-area iOS (`env(safe-area-inset-bottom)`), active pill mượt.
- **`[MODIFY]` `src/components/transactions/TransactionsManager.tsx`**: Nhóm giao dịch theo ngày kèm thứ tiếng Việt & tổng phụ ngày, hiển thị `CategoryIconBadge`, form thêm/sửa nằm trong `DraggableBottomSheet` + `CategorySelector`, nút mở `CsvExportSheet`, pill lọc nhanh Chi/Thu, nút xóa ô tìm kiếm, `ToastBanner` và empty state thân thiện.
- **`[MODIFY]` `src/components/budgets/BudgetsManager.tsx`**: Hiển thị `CategoryIconBadge`, `CategorySelector`, thẻ tổng quan ngân sách tháng, vạch mốc 80% trên thanh tiến trình, nút sửa nhanh 1 chạm hạn mức đã có, `ToastBanner`.
- **`[MODIFY]` `src/components/reports/ReportsDashboard.tsx`**, **`CategoryDonutChart.tsx`**, **`DailyCashflowChart.tsx`**: Gắn `CategoryIconBadge` trên từng dòng danh mục, dùng `SlidingTabs` chuyển Miền/Cột, thay nút tải CSV tĩnh bằng thẻ Xuất CSV chỉnh chu mở `CsvExportSheet`.
- **`[MODIFY]` `src/components/auth/LoginForm.tsx`**, **`src/app/login/page.tsx`**, **`src/components/admin/AdminConsole.tsx`**: Nút hiện/ẩn mật khẩu + hiệu ứng rung lỗi `.t-input.is-shaking` trên đăng nhập; hiển thị `CategoryIconBadge` & `CategoryIconPicker` trong tab Danh mục mặc định của Admin.

---

## 5. Kế hoạch kiểm thử & xác minh (`INV-11`)

### 5.1. Kiểm thử tự động
Chạy đầy đủ các cổng chất lượng và đọc toàn bộ `stdout`/`stderr`:
- `npm run lint` — đạt exit code 0, không có error/warning.
- `npm run typecheck` — đạt exit code 0 (`next typegen && tsc --noEmit`).
- `npm run test` — toàn bộ unit test cũ + mới (`icon-catalog.test.ts`, `csv-exporter.test.ts`, `live-speech-preview.test.ts`) đều pass.
- `npm run build` — build Next.js 16 thành công.

### 5.2. Kiểm thử giao diện trên trình duyệt
- Khởi chạy server sản phẩm cục bộ (`npm run start`) và dùng browser subagent kiểm tra `/` và `/login` trên cả kích thước **mobile (390×844)** lẫn **desktop (1280×800)**, rà soát console/network errors, tương tác nút hiện/ẩn mật khẩu và chụp ảnh màn hình minh chứng.

### 5.3. Checklist người dùng kiểm thử sau khi dậy
1. Chạy file SQL **`supabase/migrations/0005_category_icons_and_order.sql`** trong Supabase SQL Editor để lưu vĩnh viễn icon và thứ tự kéo thả vào DB (trước đó app vẫn chạy bình thường nhờ fallback tự động).
2. Đăng nhập trên Android Chrome thật / Desktop Chrome:
   - Thử **Nói AI**: xác nhận sóng âm 16 cột chạy mượt, nói tới đâu chữ hiện tới đó trong hộp trực tiếp, sau khi dừng vẫn nhận transcript chuẩn từ Cloudflare Whisper; thử kéo thả một file `.m4a/.wav/.webm` vào ô Audio Dropzone.
   - Thử **Danh mục**: tạo danh mục mới và chọn icon từ bộ 34 icon; kéo giữ tay cầm `⋮⋮` để đổi thứ tự danh mục và kiểm tra icon xuất hiện đồng bộ bên Giao dịch, Ngân sách, Báo cáo.
   - Thử **Xuất CSV** từ màn hình Báo cáo hoặc Giao dịch: mở bằng Microsoft Excel, kiểm tra tiếng Việt có dấu chuẩn, bảng tổng hợp + phân bổ danh mục + chi tiết 12 cột sắc nét.
3. Merge nhánh `feat/ui-ux-csv-icons-realtime-voice` vào `main` sau khi hài lòng (hoặc tạo PR trên GitHub).

---

## 6. Trạng thái hoàn thành & Kết quả kiểm chứng

### 6.1. Checklist triển khai
- [x] **Motion tokens & shared UI primitives (`transitions-dev`):** `src/app/globals.css`, `SlidingTabs`, `DraggableBottomSheet`, `ToastBanner`, `AnimatedSuccessCheck` kèm guard `@media (prefers-reduced-motion: reduce)` (commit `0356189`).
- [x] **Hệ thống 34 icon danh mục & Migration `0005`:** `supabase/migrations/0005_category_icons_and_order.sql`, `schema-compat.ts`, `icon-catalog.ts` (+ 4 unit tests), `server-categories.ts`, `CategoryIconBadge`, `CategoryIconPicker`, `CategorySelector`, `SortableCategoryList` (kéo thả mượt + nút mũi tên bàn phím), API `/api/categories/reorder` và đồng bộ icon qua toàn bộ API/page (commit `1f910f8`).
- [x] **Xuất CSV chỉnh chu chuẩn kế toán (`D-14`, `INV-03`):** `csv-exporter.ts` (+ 6 unit tests, chặn formula injection kể cả khoảng trắng đầu dòng, giữ nguyên `UTF-8 BOM` ở 3 byte đầu, chế độ `report`/`raw`, dấu phân cách `,`/`;`, 12 cột chi tiết, tổng cộng số nguyên tĩnh không công thức Excel), API `/api/reports/export-csv` validate Zod đầy đủ, và `CsvExportSheet` (commit `a42effe`).
- [x] **Ghi âm thời gian thực 2 lớp & Audio Dropzone (`D-08`, `P-01`, `INV-07`):** `live-speech-preview.ts` (+ 4 unit tests), `live-pcm-sampler.ts`, API `/api/ai/stt-preview` (không ghi `ai_logs`), `AudioFileDropzone`, nâng cấp `VoiceExpenseWorkbench` với sóng âm 16 cột, vòng xung pulse, hộp phụ đề thời gian thực (toggle bật/tắt + `.t-stream-w`), `.t-think` shimmer, chip câu mẫu nhanh, khôi phục an toàn khi micro bị lặng (commit `3bbb048`).
- [x] **Đồng bộ UI/UX toàn app:** `AppShellNav` (safe-area iOS), `TransactionsManager` (nhóm theo ngày, icon, Bottom Sheet, lọc nhanh `SlidingTabs`, nút xuất CSV, Toast), `BudgetsManager` (tổng quan ngân sách tháng, vạch mốc 80%, sửa nhanh 1 chạm, Bottom Sheet, icon, Toast), `ReportsDashboard` / `CategoryDonutChart` / `DailyCashflowChart` (icon danh mục, `SlidingTabs`, thẻ Xuất CSV), `LoginForm` / `login/page.tsx` (hiện/ẩn mật khẩu + rung lỗi), `AdminConsole` (chọn & hiển thị icon danh mục mặc định), `app/page.tsx` (commit `8e9e7af`).
- [x] **Cổng xác minh bắt buộc (`INV-11`):**
  - `npm run lint` (`eslint .`) — **PASS** (exit code 0, 0 errors, 0 warnings).
  - `npm run typecheck` (`next typegen && tsc --noEmit`) — **PASS** (exit code 0).
  - `npm run test` (`vitest run`) — **PASS** (**23/23 test files, 88/88 tests** — đã bổ sung unit test `MISSING_AMOUNT`, mock retry JSON `SCHEMA_VALIDATION_FAILED` và quota `429`/`3036`).
  - `npm run build` (`next build` Turbopack) — **PASS** (exit code 0, biên dịch 38 route ứng dụng / 39 mục kể cả `/_not-found`).
- [x] **Kiểm thử trình duyệt cục bộ & đẩy nhánh GitHub:** kiểm tra `/`, `/login`, `/offline` trên `npm run start` (HTTP 200, 0 lỗi console, 0 tràn ngang mobile `390×844`, nút hiện/ẩn mật khẩu hoạt động đúng); đã push 7 commit lên `origin/feat/ui-ux-csv-icons-realtime-voice`.
- [x] Chạy `supabase/migrations/0005_category_icons_and_order.sql` trên Supabase SQL Editor để lưu vĩnh viễn icon và thứ tự kéo thả danh mục. *(Người dùng xác nhận đã hoàn thành ngày 27/12/2026.)*
- [x] Chạy lại `npm run verify:security` và `npm run verify:e2e` sau khi áp dụng migration `0005` (xác minh RLS bảng mới `public.user_category_preferences`). *(Người dùng xác nhận đã hoàn thành ngày 27/12/2026.)*
- [ ] Kiểm thử trực tiếp micro ghi âm thời gian thực, kéo thả và xuất CSV mở bằng Excel trên thiết bị Android thật (+ iPhone thật nếu mượn được theo `D-03`).
- [ ] Mở Pull Request, xem xét diff và merge nhánh `feat/ui-ux-csv-icons-realtime-voice` vào `main`.
