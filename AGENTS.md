# AGENTS.md — Quy tắc làm việc cho dự án Ví Thông Minh (Smart Wallet)

> **Vai trò của tài liệu:** Đây là bộ quy tắc nền tảng dành cho OpenCode và mọi AI agent làm việc trong workspace Ví Thông Minh. Mọi kế hoạch, tài liệu thiết kế, quyết định kỹ thuật và thay đổi mã nguồn phải tuân thủ tài liệu này. Khi có mâu thuẫn, không tự chọn phương án thuận tiện hơn: phải chỉ ra mâu thuẫn, đối chiếu `DECISION_REGISTER.md` và xin quyết định trước khi thay đổi một quyết định đã khóa.

---

## 1. Tổng quan dự án

### 1.1. Sản phẩm và tên đề tài

**Tên đề tài chính thức:** *“Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt”* (tên ngắn sản phẩm: **Ví Thông Minh / Smart Wallet**).

**Loại hình học phần:** **Luận văn tốt nghiệp** (thời gian tối đa **12 tuần**, ưu tiên hoàn thành sớm; bố cục báo cáo trình bày mạch lạc theo các chương chuẩn như Niên luận/Luận văn).

**Ví Thông Minh (Smart Wallet)** là ứng dụng quản lý chi tiêu cá nhân dưới dạng **Cross-platform Progressive Web App (PWA)**, tích hợp nhận dạng giọng nói tiếng Việt và trích xuất thông tin giao dịch bằng AI.

Sản phẩm hướng đến:

- **Android:** hỗ trợ chính thức trên Google Chrome (tác giả đã có thiết bị Android thật để kiểm thử xuyên suốt).
- **iOS:** thiết kế tương thích Cross-platform cho Safari (tab trình duyệt và PWA cài từ Add to Home Screen theo cơ chế Apple). **Lưu ý trạng thái thiết bị:** tác giả hiện chưa có iPhone cá nhân; bắt buộc phải mượn iPhone thật kiểm thử tại các mốc Gate trước khi tuyên bố đã xác minh hỗ trợ iOS (không bao giờ ghi “đã hỗ trợ hoàn toàn trên iOS” nếu chưa có biên bản test trên máy thật).
- **PC:** trang quản trị web tối giản dành cho quản trị viên.
- **Kiến trúc:** một codebase, một backend, một cơ sở dữ liệu và một pipeline AI dùng chung cho Android và iOS.

Đây là **PWA**, không phải ứng dụng Mobile Native. Không chuyển sang React Native, Expo, Flutter, Swift hoặc Kotlin nếu chưa có yêu cầu mới được chủ dự án chấp thuận.

### 1.2. Mục tiêu cốt lõi

Người dùng có thể nói một câu tiếng Việt chứa một giao dịch, ví dụ: “Sáng nay ăn phở bốn lăm ngàn”. Hệ thống ghi âm, gửi audio đến backend, nhận dạng tiếng nói, trích xuất dữ liệu giao dịch thành JSON, kiểm tra bằng schema và quy tắc nghiệp vụ, sau đó hiển thị **bản nháp** để người dùng xem, sửa và xác nhận.

**Không bao giờ tự động lưu giao dịch do AI tạo ra khi người dùng chưa xác nhận.**

### 1.3. Ràng buộc chính và định hướng ưu tiên

- Thời gian thực hiện luận văn: **tối đa 12 tuần** (ưu tiên triển khai gọn gàng và hoàn thành sớm để dành thời gian cho kiểm thử và đánh giá số liệu).
- Ngân sách vận hành mục tiêu: **0 VNĐ/tháng** (không gắn thẻ thanh toán, không bật billing, không dùng dịch vụ trả phí/pay-as-you-go).
- **Trọng tâm số 1:** hoàn thiện một **quy trình AI trọn vẹn, tin cậy và đo lường được** (`giọng nói → văn bản → trích xuất giao dịch → kiểm tra/bản nháp → xác nhận → lưu dữ liệu`), đi kèm **kiểm thử kỹ lưỡng và đánh giá AI bằng số liệu thực tế** để tăng tính thuyết phục khoa học.
- **Mức độ của các chức năng quản lý thu chi:** thiết kế **đủ dùng, gọn nhẹ, ổn định**, không mở rộng giao diện hay nghiệp vụ quá mức làm loãng trọng tâm luận văn.
- Người triển khai là sinh viên có trình độ lập trình trung bình, có sử dụng AI hỗ trợ code. Giải pháp phải dễ hiểu, có thể kiểm tra, ít thành phần và dễ sửa lỗi.

---

## 2. Phạm vi nghiệp vụ đã thống nhất

### 2.1. Bốn nhóm chức năng chính (AI cốt lõi sâu — quản lý thu chi đủ dùng)

1. **Nhập giao dịch bằng AI (trọng tâm chính):** ghi âm 3–7 giây hoặc nhập câu chữ dự phòng; upload kiểm tra phía server; STT; trích xuất JSON có lược đồ; kiểm tra quy tắc xác định; tạo bản nháp (`extract/clarify/reject`); người dùng sửa/xác nhận mới lưu; ghi nhận `ai_logs` đầy đủ cho đánh giá.
2. **Quản lý giao dịch (đủ dùng):** thêm, xem, sửa, xóa giao dịch thu/chi; lọc cơ bản (thời gian, danh mục, loại, trạng thái ngày), tìm kiếm ngắn gọn và nhập tay.
3. **Danh mục, quy tắc phân loại và ngân sách (đủ dùng, phục vụ pipeline AI):** danh mục theo whitelist; bảng mapping merchant/keyword sang danh mục (phục vụ trực tiếp cho pipeline AI & ablation); gắn cờ xung đột; ngân sách cơ bản theo danh mục/tháng kèm cảnh báo 80% và 100%.
4. **Thống kê và báo cáo (đủ dùng):** tổng thu/chi, biểu đồ cơ bản theo thời gian và danh mục, xuất CSV chuẩn UTF-8 BOM (chống formula injection, chỉ gồm dữ liệu của người dùng hiện tại).

### 2.2. Quản trị

Trang quản trị PC tối giản gồm quản lý người dùng và vai trò, danh mục mặc định, xem mapping/cờ xung đột, nhật ký AI và các ca lỗi.

- Admin không mặc định được xem giao dịch cá nhân của người dùng.
- Quyền admin phải được kiểm tra phía server và tại cơ sở dữ liệu khi phù hợp; không dựa vào việc ẩn nút hoặc ẩn trang trên giao diện.

### 2.3. Ngoài phạm vi

Không tự ý bổ sung các chức năng sau:

- OCR hóa đơn.
- Liên kết ngân hàng hoặc tự động đọc thông báo ngân hàng.
- Nhiều giao dịch trong một câu nói.
- Dự báo chi tiêu.
- Phát hiện giao dịch bất thường.
- Huấn luyện hoặc fine-tune mô hình AI.
- Ghi âm nền, ghi âm khi ứng dụng đóng, hoặc xử lý audio liên tục.
- Ứng dụng APK/CH Play/App Store dạng native.
- Các tính năng ngoài bốn nhóm nghiệp vụ và phần quản trị đã nêu.

Nếu có ý tưởng mới, ghi vào mục “Hướng phát triển”; không tự đưa vào MVP.

---

## 3. Trạng thái quyết định và nguyên tắc không tự ý thay đổi

Mọi quyết định quan trọng phải được ghi trong `DECISION_REGISTER.md` với mã định danh và trạng thái.

### 3.1. Trạng thái

- **ACCEPTED / LOCKED:** đã chốt; agent phải tuân thủ.
- **PENDING / NEEDS PROTOTYPE:** chưa chốt; cần thử nghiệm kỹ thuật hoặc xác minh tài liệu.
- **NEEDS SUPERVISOR CONFIRMATION:** cần giảng viên hướng dẫn hoặc đơn vị phụ trách xác nhận.
- **BLOCKED:** chưa thể tiếp tục do thiếu điều kiện hoặc bằng chứng.
- **REJECTED:** đã loại; không tự đưa trở lại.

### 3.2. Mã quyết định

Duy trì quy ước đang dùng trong workspace:

- `D-xx`: quyết định kiến trúc/kỹ thuật.
- `P-xx`: quyết định nhà cung cấp hoặc model AI.
- `S-xx`: nội dung cần GVHD/đơn vị phụ trách xác nhận.
- `INV-xx`: bất biến nghiệp vụ/kỹ thuật không được vi phạm.
- `G1–G5`: các cổng kiểm soát tiến độ.

Không đổi mã hoặc ý nghĩa của quyết định đã có. Khi thay đổi, cập nhật trạng thái, lý do, bằng chứng, ngày và ảnh hưởng đến các tài liệu khác.

### 3.3. Quy tắc xử lý mâu thuẫn

1. Đọc `AGENTS.md`, `DECISION_REGISTER.md`, `SPEC.md` và tài liệu liên quan trước khi thay đổi.
2. Xác định nội dung nào đã khóa, nội dung nào chỉ là đề xuất.
3. Không biến một đề xuất thành quyết định đã chốt bằng cách viết lại tài liệu.
4. Nếu phát hiện quyết định cũ sai hoặc không còn khả thi, trình bày bằng chứng và phương án thay thế; không âm thầm sửa kiến trúc.
5. Không hỏi lại người dùng những thông tin đã có trong tài liệu hoặc lịch sử làm việc. Nếu thiếu thông tin thật sự cần thiết, ghi rõ giả định và câu hỏi cần quyết định.

---

## 4. Kiến trúc và công nghệ nền tảng

### 4.1. Stack mục tiêu

| Lớp | Công nghệ/giải pháp | Quy tắc |
|---|---|---|
| PWA/frontend | Next.js App Router, React, TypeScript | Một codebase cho Android và iOS |
| UI/CSS | Tailwind CSS | Mobile-first, responsive; shadcn/ui chỉ dùng khi thực sự cần |
| Validation | Zod | Kiểm tra dữ liệu ở server; không tin dữ liệu client |
| Backend | Next.js Route Handlers, Node.js Runtime | Xử lý nghiệp vụ và điều phối AI phía server |
| Database | Supabase PostgreSQL | Migration bằng SQL; RLS là bắt buộc |
| Authentication | Supabase Auth | Kiểm tra phiên và quyền phía server |
| File storage | Supabase Storage private | Chỉ lưu audio khi nghiệp vụ/đồng thuận yêu cầu |
| Hosting | Vercel Functions | Chỉ dùng gói miễn phí đáp ứng điều khoản và giới hạn |
| AI | Cloudflare Workers AI là ứng viên chính | Chỉ khóa provider/model sau Gate 1 |

### 4.2. Phiên bản thư viện

Đề cương phiên bản 1.1 có nêu một số phiên bản dự kiến, gồm Next.js 16.5.3, React 19.3.1, TypeScript 6.0.3, Tailwind CSS 4.3.5, Zod 4.6.7, `@supabase/supabase-js` 2.121.0, `@supabase/ssr` 0.12.7 và Node.js 24.x.

Các số phiên bản này là **baseline cần kiểm tra**, không phải lý do để cài mù quáng. Trước khi khóa dependency, agent phải:

1. Kiểm tra phiên bản có tồn tại và còn được hỗ trợ tại thời điểm triển khai.
2. Kiểm tra tương thích giữa Next.js, React, React DOM, TypeScript, Node.js và các thư viện liên quan.
3. Kiểm tra yêu cầu Node.js của Next.js và nền tảng triển khai.
4. Kiểm tra tài liệu chính thức và release notes.
5. Ghi phiên bản chính xác vào `package.json` và khóa bằng lockfile.
6. Dùng `npm ci` để cài lại môi trường từ lockfile.
7. Không tự nâng cấp dependency giữa kỳ nếu không có lỗi hoặc lý do đã được duyệt.

`@supabase/ssr` thuộc nhánh phiên bản 0.x trong baseline; phải ghim chặt và tránh tự động nâng cấp. Không gọi một phiên bản là beta nếu chưa có bằng chứng chính thức.

### 4.3. Công nghệ không sử dụng trong MVP

Không thêm Prisma, Redis, microservices, Kubernetes, Docker bắt buộc, hàng đợi bên ngoài hoặc hạ tầng trả phí nếu không có blocker được chứng minh và chủ dự án chấp thuận.

Không thêm thư viện chỉ để giải quyết một vấn đề nhỏ nếu API nền tảng hiện có đã đáp ứng.

---

## 5. Cross-platform PWA: Android và iOS

### 5.1. Mục tiêu hỗ trợ

- **Android:** Google Chrome là trình duyệt hỗ trợ chính thức.
- **iOS:** Safari là trình duyệt hỗ trợ chính thức; kiểm thử cả chế độ tab trình duyệt và PWA cài từ Add to Home Screen.
- **PC:** Chrome hoặc Edge cho trang quản trị.

Không mặc định Chrome/Edge trên iOS có cùng engine hoặc hành vi với bản Android. Không cam kết mọi trình duyệt mobile nếu chưa kiểm thử.

### 5.2. Phiên bản hệ điều hành tối thiểu

Không tự chốt phiên bản Android/iOS tối thiểu chỉ dựa vào suy đoán hoặc đề xuất trước đó. Phiên bản tối thiểu phải được xác định bằng:

- Tài liệu chính thức hiện hành của MDN, WebKit và Apple.
- Khả năng hỗ trợ `getUserMedia`, `MediaRecorder`, PWA và định dạng audio.
- Prototype trên thiết bị thật.
- Phạm vi thiết bị người dùng có thể tiếp cận.

Ghi rõ phiên bản đã kiểm thử và phiên bản hỗ trợ chính thức. Phiên bản chưa kiểm thử chỉ được ghi là “chưa xác minh”.

### 5.3. Nguyên tắc PWA

- Bắt buộc HTTPS.
- Có Web App Manifest, icon và metadata cần thiết.
- Hỗ trợ cài đặt trên Android và hướng dẫn Add to Home Screen trên iOS.
- Kiểm thử chế độ standalone và chế độ mở trong trình duyệt.
- Không yêu cầu quyền microphone khi vừa mở ứng dụng.
- Không ghi âm nền hoặc khi ứng dụng đã đóng.
- Có hướng dẫn riêng cho người dùng khi trình duyệt không hỗ trợ hoặc quyền bị từ chối.

### 5.4. Service Worker và offline

- Service Worker chỉ cache app shell/tài nguyên tĩnh đã được xác định.
- Không cache API response, trang admin, audio, transcript, dữ liệu tài khoản hoặc signed URL.
- Không dùng cơ chế offline thử nghiệm của framework khi chưa đánh giá.
- Nếu cần lưu bản nháp chưa gửi, dùng IndexedDB với TTL tối đa 24 giờ, có cơ chế dọn hết hạn và xóa thủ công.
- Không tự động gửi hàng loạt khi mạng trở lại. Người dùng phải chủ động bấm gửi lại.
- Khi gửi lại, giữ nguyên `request_id` để chống tạo giao dịch trùng.
- Làm rõ bản nháp offline có lưu audio Blob hay chỉ lưu dữ liệu nhập; mặc định ưu tiên không giữ audio nếu không cần thiết.

---

## 6. Microphone và kiến trúc audio — khu vực rủi ro cao

### 6.1. Nguyên tắc chung

Trình duyệt chỉ có nhiệm vụ ghi âm và gửi audio. Không sử dụng Web Speech API / `SpeechRecognition` làm STT chính vì hỗ trợ không đồng đều giữa trình duyệt.

Sử dụng API nền tảng phù hợp như:

- `navigator.mediaDevices.getUserMedia()`.
- `MediaRecorder`.
- `MediaRecorder.isTypeSupported()`.
- `Blob`.

Không hardcode `audio/webm`, `audio/mp4` hoặc một MIME duy nhất.

### 6.2. Luồng ghi âm chuẩn

1. Người dùng chủ động nhấn nút ghi âm.
2. Kiểm tra HTTPS và khả năng hỗ trợ của trình duyệt.
3. Xin quyền microphone đúng thời điểm.
4. Phát hiện MIME type mà trình duyệt hỗ trợ.
5. Ghi âm 3–7 giây.
6. Dừng recorder và toàn bộ MediaStream tracks.
7. Kiểm tra Blob không rỗng, MIME thực tế, thời lượng và kích thước.
8. Cho phép ghi lại hoặc nghe lại nếu giao diện có hỗ trợ.
9. Gửi file qua HTTPS đến backend.
10. Xử lý trạng thái thành công/lỗi và giải phóng tài nguyên.

### 6.3. MIME và codec

Các định dạng như WebM/Opus và MP4/AAC là những ứng viên cần kiểm thử, không phải cam kết tương thích tuyệt đối trên mọi thiết bị.

Yêu cầu:

- Dùng `MediaRecorder.isTypeSupported()` trước khi chọn MIME.
- Ghi nhận MIME thực tế của Blob.
- Không tự đổi phần mở rộng file để giả định chuyển đổi codec.
- Backend kiểm tra signature/magic bytes hoặc dùng bộ đọc định dạng phù hợp; không chỉ tin `Content-Type` do client gửi.
- Kiểm tra khả năng giải mã/đầu vào của model STT với từng định dạng thực tế.
- Nếu một định dạng không được STT provider chấp nhận, phải xác định phương án chuyển đổi hoặc fallback nhập chữ; không tự thêm dịch vụ trả phí.
- Phương pháp kiểm tra thời lượng phía server phải được thiết kế và thử nghiệm; không chỉ tin duration do frontend gửi.

### 6.4. Giới hạn audio

Baseline nghiệp vụ:

- Thời lượng mục tiêu: 3–7 giây.
- Kích thước tối đa: 2 MB.
- Kiểm tra ở cả client và backend.
- Request vượt giới hạn phải bị từ chối rõ ràng và hướng dẫn ghi lại hoặc nhập chữ.

Giới hạn phải được đối chiếu với giới hạn request body của Vercel Functions và cách triển khai thực tế. Không tăng ngưỡng nếu chưa xác minh hạ tầng.

### 6.5. Các tình huống phải xử lý

- Người dùng từ chối quyền.
- Người dùng đã thu hồi quyền.
- Không có microphone.
- Microphone đang được ứng dụng khác sử dụng.
- `getUserMedia()` không được hỗ trợ hoặc bị từ chối.
- Người dùng chuyển app, khóa màn hình hoặc có cuộc gọi khi đang ghi.
- Recorder bị dừng bất thường.
- File rỗng, MIME không hợp lệ, codec không tương thích.
- Audio quá ngắn, quá dài hoặc quá 2 MB.
- Mất mạng khi upload.
- App bị reload hoặc đóng giữa lúc ghi.

Mỗi lỗi quan trọng cần có mã lỗi ổn định, thông điệp người dùng hiểu được và hành động khôi phục. Luôn có ô nhập câu chữ dự phòng khi còn Internet nhưng micro/STT lỗi.

### 6.6. Bằng chứng hỗ trợ iOS

Không tuyên bố hỗ trợ iOS chỉ vì trang web mở được trên Safari. Phải kiểm thử trên iPhone thật, riêng biệt cho:

- Safari tab.
- PWA đã cài từ Home Screen.
- Cấp quyền lần đầu.
- Từ chối/thu hồi quyền.
- Đóng và mở lại PWA.
- Ghi âm, MIME thực tế, upload và STT.

Các lỗi WebKit có thể phụ thuộc phiên bản iOS/Safari. Agent phải kiểm tra tình trạng hiện tại khi triển khai, không coi một báo cáo lỗi cũ là hành vi cố định của mọi thiết bị.

---

## 7. Pipeline AI và kiểm soát đầu ra

### 7.1. Pipeline chuẩn

`PWA → Next.js Route Handler → STTProvider → ExtractionProvider → Zod + business rules → draft → user confirmation → Supabase`.

Tách STT và LLM thành hai interface/provider adapter. MVP chỉ có một implementation chính thức cho mỗi interface sau Gate 1. Không xây dựng hệ thống đa provider phức tạp.

### 7.2. Nhà cung cấp AI

- **Cloudflare Workers AI Free (lựa chọn chính thức định hướng bởi chủ dự án):** đảm nhiệm cả hai tầng tách biệt — STT (`Whisper` đa ngôn ngữ) và LLM trích xuất (`JSON Mode`), dùng chung hạn mức 10.000 Neurons/ngày, không cần thẻ thanh toán, có Zero Data Retention (ZDR) cho request đồng bộ. Model ID chính xác và tính tương thích MIME audio thực tế được xác minh trên tài khoản thật và khóa tại Gate 1.
- **Groq Free (phương án dự phòng 0 VNĐ có điều kiện):** chỉ kích hoạt xem xét nếu Cloudflare Workers AI gặp blocker kỹ thuật không khắc phục được (ví dụ không giải mã được audio hoặc ngừng miễn phí), sau khi xác minh quota, điều khoản dữ liệu, không yêu cầu thẻ/nạp tiền và được GVHD duyệt.
- **Gemini API (Free Tier & Paid Tier / Google AI Pro) — ĐÃ LOẠI KHỎI MVP (`REJECTED`):** không sử dụng trong MVP vì Gemini API Free Tier dùng nội dung để cải thiện sản phẩm/có người đọc (không phù hợp dữ liệu tình nguyện viên tại Việt Nam), còn dùng credit 10 USD/tháng từ gói Google AI Pro bắt buộc gắn thẻ/Google Cloud Billing (trái ràng buộc cứng 0 VNĐ/không thẻ của dự án).

**Model ID cụ thể chỉ được xem là đã khóa tại Gate 1** sau khi pilot trên tài khoản Cloudflare thật và xác minh model ID, chất lượng tiếng Việt, định dạng audio, quota Neurons thực tế, điều khoản ZDR, vùng xử lý, sub-processors và việc không bắt buộc nạp tiền.

Không tự chuyển provider khi hết quota. Khi hết quota:

- Dừng gọi AI.
- Trả lỗi ứng dụng có kiểm soát, ví dụ `PROVIDER_QUOTA_EXCEEDED`.
- Hiển thị thông báo.
- Cho phép người dùng nhập câu chữ hoặc thử lại sau.
- Không tự động nâng gói, bật billing, nạp credit hoặc chuyển sang provider khác.

### 7.3. Xác minh model

Trước khi dùng bất kỳ model nào, kiểm tra tài liệu chính thức về:

- Model ID chính xác.
- Endpoint và request/response format.
- Ngôn ngữ hỗ trợ.
- MIME/codec audio hỗ trợ.
- Giới hạn file, token, request và quota.
- JSON Mode / Structured Output / JSON Schema có thực sự được hỗ trợ không.
- Giấy phép và điều khoản sử dụng.
- Chính sách lưu trữ, logging, training và retention.
- Khu vực xử lý và sub-processors nếu liên quan.

Không suy ra JSON Schema support từ việc model có thể trả JSON. Không coi JSON Mode là bảo đảm tuân thủ schema; Zod vẫn bắt buộc.

### 7.4. Quy tắc trích xuất

Đầu ra LLM cần có cấu trúc xác định, tối thiểu phân biệt:

- `extract`: có đủ thông tin để tạo bản nháp.
- `clarify`: thiếu hoặc mơ hồ, cần hỏi người dùng.
- `reject`: ngoài phạm vi, ví dụ nhiều giao dịch trong một câu hoặc không phải giao dịch.

Các trường giao dịch được kiểm tra bằng Zod và quy tắc server. Không tin trực tiếp đầu ra LLM.

Quy tắc nghiệp vụ:

- Số tiền là số nguyên VND dương, không dùng số thực.
- Chuẩn hóa các cách nói số tiền bằng chữ, đơn vị nghìn/ngàn/triệu và từ lóng theo lexicon có phiên bản.
- Từ lóng mơ hồ phải hỏi lại, không đoán.
- Khoảng tiền ngoài ngưỡng tham chiếu 1.000–10.000.000 VND được cảnh báo, không âm thầm xóa.
- Ngày tương đối được chuẩn hóa ở server theo `Asia/Ho_Chi_Minh` và thời điểm ghi nhận hợp lệ.
- LLM không tự biến ngày tương đối thành ngày tuyệt đối nếu quy tắc yêu cầu server xử lý.
- Ngày không xác định lưu `transaction_date = NULL` và `date_status = 'unknown'`.
- Ngày tương lai bị chặn.
- Danh mục phải thuộc whitelist.
- Mapping merchant được ưu tiên trước keyword; keyword phải khớp ranh giới từ phù hợp tiếng Việt.
- Mapping xung đột phải gắn cờ để người dùng chọn.
- Mapping không được thay đổi số tiền hoặc ngày.
- Thiếu số tiền hoặc loại giao dịch phải hỏi lại.
- Phát hiện nhiều giao dịch trong một câu phải từ chối và yêu cầu nói từng câu.

Không dùng confidence tự khai của LLM để tuyên bố xác suất đúng hoặc đánh giá calibration nếu không có phương pháp hiệu chuẩn độc lập.

### 7.5. Human-in-the-loop

- AI chỉ tạo bản nháp.
- Người dùng được xem và sửa.
- Chỉ khi người dùng xác nhận mới ghi giao dịch.
- Không tạo row giao dịch trước xác nhận.
- Khi retry hoặc timeout, không được tạo giao dịch trùng.

---

## 8. Backend, API và database

### 8.1. Backend

- Dùng Next.js App Router Route Handlers trên Node.js Runtime của Vercel Functions.
- Không nhầm Route Handlers với Pages Router API Routes.
- Mọi endpoint nhạy cảm phải tự xác thực phiên và quyền.
- Xử lý input theo nguyên tắc fail-closed: dữ liệu sai hoặc thiếu quyền thì từ chối.
- Chuẩn hóa format lỗi và status code.
- Timeout/retry có giới hạn; không retry vô hạn.

### 8.2. Supabase SSR và quyền truy cập

- Dùng `@supabase/ssr` theo hướng dẫn chính thức tương thích phiên bản Next.js đã khóa.
- Với Next.js 16, kiểm tra cách dùng `proxy.ts` theo tài liệu hiện hành; không sao chép ví dụ của phiên bản cũ một cách máy móc.
- Xác thực JWT/session ở server bằng phương thức được tài liệu Supabase khuyến nghị, ví dụ `getClaims()` khi phù hợp phiên bản.
- `proxy.ts` không thay thế kiểm tra quyền trong Route Handler.
- RLS phải bật cho các bảng chứa dữ liệu người dùng.
- `user_id` lấy từ danh tính đã xác thực, không tin giá trị client gửi.
- Publishable/anon key chỉ được dùng đúng mục đích client và với RLS phù hợp.
- `service_role`/secret key chỉ dùng server-side cho tác vụ quản trị đã kiểm kê; không bao giờ xuất hiện trong bundle hoặc response client.
- Admin role lưu riêng (ví dụ `user_roles`) và kiểm tra phía server/database; không dựa vào metadata tự khai của người dùng.

### 8.3. Database tối thiểu

Các bảng nghiệp vụ chính theo baseline:

- `transactions`
- `budgets`
- `categories`
- `category_mappings`
- `ai_logs`
- `user_roles`

Nếu dùng dữ liệu nghiên cứu, phải tách biệt schema/bảng/bucket nghiên cứu khỏi dữ liệu nghiệp vụ.

Mọi schema thay đổi phải đi qua SQL migration có thể chạy lại theo quy trình rõ ràng; không chỉ sửa trực tiếp trên Dashboard rồi quên cập nhật mã nguồn.

### 8.4. Ràng buộc dữ liệu

- Số tiền lưu kiểu số nguyên phù hợp, dương và tính bằng VND.
- `transaction_date` có thể NULL khi `date_status = 'unknown'`.
- Có CHECK constraint bảo đảm trạng thái ngày nhất quán.
- Unique idempotency key theo `(user_id, request_id)`.
- Dùng index phù hợp với truy vấn theo người dùng, ngày, danh mục và loại giao dịch.
- Chỉ giao dịch đã xác nhận và có ngày chính xác mới được tính vào ngân sách tháng.
- Giao dịch ngày chưa xác định được hiển thị riêng, không cộng vào tổng tháng.

### 8.5. Idempotency

Mỗi lần bắt đầu một yêu cầu nhập giao dịch sinh một UUID `request_id`.

- Cùng một yêu cầu retry phải giữ cùng `request_id`.
- Xác nhận lưu phải idempotent ở backend/database.
- Retry sau timeout không được tạo bản ghi trùng.
- Phải kiểm thử double click, gửi lại request và timeout sau khi DB đã commit.

### 8.6. API contract

Trước khi triển khai frontend/backend song song, hoàn thiện API contract với:

- Method và path.
- Authentication/authorization.
- Request schema.
- Response schema.
- Error code và status code.
- Idempotency behavior.
- Timeout/retry policy.
- Giới hạn payload.

Không để frontend và backend tự đoán cấu trúc JSON của nhau.

---

## 9. PWA offline, dữ liệu cục bộ và đồng bộ

- Online là chế độ hoạt động chính.
- Khi còn Internet nhưng micro/STT lỗi, cho phép nhập câu chữ để tiếp tục trích xuất.
- Khi mất Internet hoàn toàn, không gọi AI.
- Nếu cần, lưu bản nháp chưa gửi trên thiết bị tối đa 24 giờ.
- Hiển thị trạng thái “chưa đồng bộ”.
- Cho phép người dùng xóa bản nháp.
- Khi mạng trở lại, chỉ gửi khi người dùng chủ động bấm; giữ nguyên `request_id`.
- Xóa audio local sau khi xử lý, sau khi xác nhận thành công, khi hết TTL hoặc khi người dùng xóa.
- Không cache dữ liệu tài khoản hoặc nội dung nhạy cảm bằng Service Worker.

---

## 10. Logging và xử lý lỗi

### 10.1. `ai_logs`

Chỉ lưu các metadata cần thiết cho vận hành/đánh giá, ví dụ:

- `request_id`.
- Provider/model.
- `prompt_version`.
- `schema_version`.
- Thời gian xử lý.
- Trạng thái và mã lỗi.
- Nhóm kết quả.
- Tên các trường người dùng đã sửa (`edited_fields`).
- Số liệu token/usage nếu provider trả về và việc lưu là cần thiết.

Không lưu:

- API key/token bí mật.
- Audio thô.
- Transcript.
- Email/PII.
- Signed URL.
- Nội dung request nhạy cảm.

### 10.2. Nhóm lỗi

Phân biệt tối thiểu:

- Lỗi quyền/microphone.
- Lỗi file/MIME/codec/duration/size.
- Lỗi mạng/upload.
- Lỗi STT.
- Transcript rỗng.
- Lỗi LLM/JSON/schema.
- Lỗi validation/nghiệp vụ.
- Hết quota.
- Lỗi authentication/authorization.
- Lỗi database.

Không trả stack trace, API key hoặc thông tin hạ tầng nhạy cảm cho client.

---

## 11. Bảo mật, quyền riêng tư và dữ liệu nghiên cứu

### 11.1. Nguyên tắc dữ liệu

Audio giọng nói có thể nhận diện người nói. Không tuyên bố audio đã ẩn danh chỉ vì đã thay tên bằng mã. Dùng thuật ngữ **giả danh hóa (pseudonymization)** khi phù hợp.

Không thu dữ liệu tài chính thật trong tập nghiên cứu. Không yêu cầu họ tên, email hoặc số điện thoại nếu không cần thiết.

### 11.2. Consent và nhà cung cấp

Tách biệt:

- Đồng ý xử lý audio qua nhà cung cấp STT/LLM.
- Đồng ý lưu audio/transcript/nhãn cho bộ dữ liệu nghiên cứu.

Người chỉ đồng ý xử lý nhưng không đồng ý lưu nghiên cứu không được đưa audio vào bộ dữ liệu nghiên cứu.

Trước thu thập chính thức, nội dung consent phải phản ánh chính xác provider, sub-processors, mục đích, vùng xử lý, retention, chuyển dữ liệu xuyên biên giới và quy trình rút dữ liệu. Những yêu cầu cần xác nhận pháp lý/đạo đức phải được GVHD/đơn vị phụ trách duyệt; agent không tự tuyên bố tuân thủ pháp luật tuyệt đối.

### 11.3. Lưu trữ audio

- Bucket research và app phải private nếu được sử dụng.
- Dùng signed URL thời hạn ngắn (baseline tối đa 5 phút) và không ghi URL vào log.
- Audio xử lý nghiệp vụ thông thường được xóa sau khi có transcript, mục tiêu tối đa 7 ngày để xử lý lỗi nếu cần.
- Audio nghiên cứu chỉ giữ khi có đồng ý riêng; thời hạn lưu theo đề cương và phê duyệt của GVHD, baseline là đến 30 ngày sau buổi bảo vệ rồi xóa.
- Phải có quy trình xóa ở Storage, Database và bản sao thuộc nhóm nghiên cứu.
- Không lưu thêm bản sao ngoài quy trình đã công bố.

Nếu điều khoản dịch vụ hoặc phê duyệt không cho phép, không mở thu thập chính thức; dùng dữ liệu tổng hợp/pilot được phép hoặc phương án cục bộ được GVHD duyệt.

### 11.4. Kiểm tra điều khoản dịch vụ

Các gói miễn phí có thể thay đổi quota, chính sách training, retention, vùng xử lý, sub-processors hoặc điều kiện sử dụng. Trước Gate 1 và trước mỗi đợt thu thập, xác minh lại tài liệu chính thức và tài khoản thực tế.

Đặc biệt rà soát Vercel Hobby: điều kiện phi thương mại, cài đặt liên quan đến sử dụng nội dung để cải thiện/huấn luyện mô hình và bằng chứng opt-out nếu có. Không dùng Vercel Hobby cho dữ liệu người tham gia nếu GVHD/đơn vị phụ trách chưa chấp thuận việc xử lý và điều khoản liên quan.

---

## 12. Ngân sách 0 VNĐ/tháng

Đây là ràng buộc cứng của dự án, không phải mục tiêu có thể tự ý nới.

- Chỉ dùng thư viện mã nguồn mở theo giấy phép phù hợp và dịch vụ có gói miễn phí thực sự đáp ứng yêu cầu.
- Không dùng pay-as-you-go.
- Không bật billing, nạp credit hoặc tự động nâng cấp.
- Không dùng dịch vụ bắt buộc nhập thẻ/nạp tiền nếu điều đó khiến dự án có rủi ro phát sinh thanh toán hoặc trái yêu cầu của chủ dự án.
- Không dùng Vercel Pro, Supabase Pro, domain riêng, SMS OTP, custom SMTP trả phí hoặc model yêu cầu Workers Paid trong MVP.
- Không coi quota miễn phí là vô hạn hoặc được bảo đảm vĩnh viễn.
- Theo dõi quota và giới hạn thật trên tài khoản, không chỉ dựa vào bảng dự toán cũ.
- Khi hết quota, dừng AI và dùng nhập chữ; không tự chuyển provider hoặc phát sinh phí.

Chỉ được ghi kết luận **0 VNĐ/tháng** khi tất cả thành phần bắt buộc đã được xác minh trên tài khoản thực tế và điều khoản hiện hành. Nếu còn điều kiện chưa rõ, ghi “mục tiêu 0 VNĐ, chờ xác minh”, không tuyên bố đã đạt.

---

## 13. Dữ liệu nghiên cứu và đánh giá AI

### 13.1. Bộ dữ liệu giọng nói

Cỡ mẫu đã chốt cùng chủ dự án:

- Mục tiêu **100 clip** (thiết kế chuẩn: **10 người × 10 clip = 100 clip**; mỗi clip dài 3–7 giây).
- Mỗi người ghi âm 10 câu gồm: **4 câu rõ ràng, 3 câu tự nhiên, 3 câu khó** (nói nhanh, khẩu ngữ/từ lóng, ồn nhẹ).
- Chia **speaker-disjoint**: **5 người / 50 clip** cho tập phát triển (dev) và **5 người / 50 clip** cho tập kiểm thử (test). Tập test có 20 câu rõ, 15 câu tự nhiên, 15 câu khó (trong đó ~5–6 câu thiếu thông tin/mơ hồ có `expected_action = 'clarify'`).
- Ngân hàng câu của hai tập tách biệt, tránh câu trùng nguyên văn hoặc tương đương gần (kiểm tra bằng 4-gram/Jaccard sau chuẩn hóa).
- Nếu số tình nguyện viên thực tế khác 10 người (ví dụ 8 người), vẫn giữ cứng nguyên tắc speaker-disjoint và điều chỉnh số clip/người minh bạch (hoặc giảm mẫu có giải trình); không tạo dữ liệu giả hoặc trộn không minh bạch.

Bổ sung:

- 50 câu văn bản biên tự tạo được báo cáo riêng.
- Các ca ngoài phạm vi (OOS), ví dụ nhiều giao dịch trong một câu, được tách riêng và báo cáo riêng.
- Metadata nên có mã participant giả danh, mã clip, thiết bị, OS, trình duyệt/phiên bản, MIME, duration, kích thước, điều kiện ghi âm và split.

Không dùng 100 clip để huấn luyện/fine-tune model. Chúng dùng để đánh giá.

### 13.2. Nhãn vàng

Transcript chuẩn phải đối chiếu thủ công với audio. Nhãn gồm transcript, loại giao dịch, số tiền VND, danh mục, ngày, trạng thái ngày, ghi chú và hành động kỳ vọng (`extract/clarify/reject`). Không dùng output của model làm nhãn vàng.

Có hướng dẫn gán nhãn. Nếu có người thứ hai, kiểm tra chéo mẫu; nếu chỉ có một người, gán lại một phần mẫu sau khoảng cách thời gian phù hợp và báo cáo hạn chế.

### 13.3. Chỉ số

- STT: WER trên âm tiết, CER; không quy đổi số tiền trước khi tính WER/CER.
- Tiền/ngày: Accuracy hoặc Exact-match sau chuẩn hóa giá trị.
- Loại giao dịch/danh mục: Precision, Recall, Macro-F1 và confusion matrix.
- Ghi chú: đánh giá riêng, không ép dùng F1.
- Đầu-cuối: số đếm/tỷ lệ trích xuất chính xác, hỏi làm rõ đúng, trích xuất sai, lỗi kỹ thuật; latency p50/p95; edit rate và tỷ lệ hoàn thành không cần sửa theo định nghĩa.
- Không gộp từ chối/làm rõ đúng vào lỗi.
- Không loại mẫu lỗi kỹ thuật khỏi báo cáo chính.
- Không đánh giá calibration bằng confidence tự khai của LLM.

### 13.4. Đóng băng tập test

Tập test được giữ kín trong giai đoạn tinh chỉnh prompt/rule. Trước đánh giá chính thức phải đóng băng model, prompt, schema, mapping và tham số. Chạy tập test theo kế hoạch đã chốt; không chạy lại để làm đẹp số liệu.

### 13.5. Khảo sát người dùng

Baseline: 5–10 tình nguyện viên, mỗi người thực hiện cùng bộ 5 giao dịch bằng cả nhập tay và giọng nói; cân bằng thứ tự AB/BA. Báo cáo mô tả, không suy rộng quá cỡ mẫu. Không nhầm nhóm người dùng thử với nhóm 8 người thu bộ dữ liệu giọng nói; nếu trùng phải ghi rõ.

---

## 14. Kế hoạch 12 tuần (tối ưu hoàn thành sớm) và Gate kiểm soát

Kế hoạch ưu tiên phát hiện rủi ro audio/AI từ tuần đầu, xây xong pipeline AI cốt lõi thật sớm, giữ phần quản lý thu chi đủ dùng và dành quỹ thời gian lớn cho kiểm thử thiết bị thật và đánh giá AI bằng số liệu thực tế.

| Thời gian | Trọng tâm | Kết quả mong đợi |
|---|---|---|
| Tuần 1 | Pilot Cloudflare Workers AI (STT Whisper + LLM JSON Mode); test ghi âm/MIME trên Android thật; kiểm tra điều khoản Vercel/Supabase; dựng khung Next.js + Supabase + Auth + RLS + PWA; soạn consent | Bằng chứng pilot tài khoản thật; danh sách blocker; bản nháp consent |
| Tuần 2 | Khóa model ID Cloudflare Workers AI, consent, kiến trúc, database và mở thu thập 100 clip | **Gate 1:** provider/model 0 VNĐ và điều khoản được xác nhận |
| Tuần 3 | Triển khai trọn vẹn **Pipeline AI cốt lõi** (ghi âm → upload validate → STT → LLM → Zod & business rules → draft → confirm idempotent → `ai_logs` + nhập chữ dự phòng) | Luồng AI cốt lõi chạy trên Android thật |
| Tuần 4 | Tinh chỉnh quy tắc tiếng Việt/mapping/clarify-reject; CRUD giao dịch + danh mục + mapping; chốt chỉ tiêu trên tập dev (≥50 clip) | **Gate 2:** pipeline AI chạy trọn vẹn, xử lý đủ lỗi, ≥50 clip có nhãn |
| Tuần 5 | Hoàn thiện chức năng đủ dùng: ngân sách 80%/100%, thống kê/biểu đồ cơ bản, CSV, Admin tối giản; hoàn tất thu & gán nhãn 100 clip + 50 câu biên + OOS | **Gate 3:** bốn nhóm chức năng đủ dùng + admin + đủ dữ liệu đánh giá |
| Tuần 6–7 | Kiểm thử tích hợp, bảo mật RLS/403, kiểm thử thiết bị thật (Android thật + mượn iPhone thật test Safari tab & PWA Home Screen), deploy HTTPS, đóng băng phạm vi, quay video demo dự phòng | **Gate 4 (sớm):** đóng băng tính năng; biên bản test; video dự phòng |
| Tuần 8–9 | Đóng băng model/prompt/schema/lexicon/mapping; chạy đánh giá AI chính thức **một lần** trên 50 clip test + 50 câu biên + OOS kèm ablation B0–B3; khảo sát người dùng AB/BA (5–10 người); phân tích lỗi sâu | **Gate 5:** bộ số liệu đánh giá chính thức đầy đủ và minh bạch |
| Tuần 10–11 | Hoàn thiện báo cáo Luận văn (cấu trúc chương gọn mạch lạc), rà soát đồng bộ số liệu và góp ý GVHD | Bản báo cáo hoàn chỉnh |
| Tuần 12 | Dự phòng, sửa lỗi cuối nếu có, hoàn thiện slide, tập phản biện và bảo vệ | Bàn giao và demo |

### 14.1. Gate 1 — cuối tuần 2

Không mở thu thập chính thức và không khóa model ID nếu chưa xác minh:

- Model ID Cloudflare Workers AI (Whisper + LLM), chất lượng tiếng Việt, tương thích MIME audio.
- Quota Neurons và chi phí thực tế (0 VNĐ, không bắt buộc nạp tiền/gắn thẻ).
- Điều khoản dữ liệu (ZDR), training/retention, vùng và sub-processors.
- Consent và phê duyệt cần thiết từ GVHD/đơn vị phụ trách.
- Prototype ghi âm/upload trên Android thật (và kế hoạch mượn iPhone thật).

### 14.2. Gate 2 — cuối tuần 4

Pipeline chạy trọn vẹn từ ghi âm đến draft/confirm trên thiết bị mục tiêu; xử lý đầy đủ lỗi microphone, MIME, upload, STT, quota và clarify/reject; có nhập chữ dự phòng; đạt mốc ≥50 clip có nhãn để tinh chỉnh tập dev.

### 14.3. Gate 3 — cuối tuần 5

Bốn nhóm chức năng đủ dùng và admin tối giản vận hành ổn định; hoàn tất thu và gán nhãn 100 clip + 50 câu biên + OOS (hoặc ghi rõ phương án giảm mẫu theo nguyên tắc speaker-disjoint).

### 14.4. Gate 4 — cuối tuần 6–7

Đóng băng phạm vi tính năng; chỉ sửa lỗi; có biên bản kiểm thử chức năng, bảo mật RLS, thiết bị Android thật + trạng thái xác minh iPhone thật và video demo dự phòng.

### 14.5. Gate 5 — tuần 8–9

Đóng băng model, prompt, schema, lexicon, mapping và ngưỡng; chạy đánh giá tập test (50 clip) + 50 câu biên + OOS + ablation B0–B3 theo đúng protocol; hoàn thành khảo sát AB/BA; báo cáo trung thực mọi lỗi.

---

## 15. Kiểm thử và Definition of Done

### 15.1. Test bắt buộc

- Android Chrome thật.
- iPhone Safari thật.
- Safari tab và PWA Home Screen.
- Quyền microphone, thu hồi quyền, app lifecycle.
- MIME/codec thực tế và upload.
- File rỗng, quá ngắn, quá dài, quá 2 MB, sai MIME.
- STT tiếng Việt và LLM extraction.
- JSON invalid, timeout, quota 429/limit, transcript rỗng.
- Nhập chữ dự phòng và offline draft.
- CRUD, ngân sách, mapping, báo cáo, CSV.
- Idempotency và retry.
- RLS giữa ít nhất hai tài khoản người dùng.
- Admin endpoint trả từ chối khi người dùng thường truy cập.
- Không có secret trong client bundle hoặc log.

### 15.2. Definition of Done cho một chức năng

Một chức năng chỉ được coi là hoàn thành khi:

1. Có mô tả yêu cầu và tiêu chí chấp nhận.
2. Có API contract/schema nếu liên quan.
3. Có xử lý trạng thái thành công, loading, lỗi và rỗng.
4. Có kiểm tra quyền và dữ liệu ở server khi cần.
5. Có unit test / integration test phù hợp.
6. **Vượt Cổng Xác minh Bắt buộc (`INV-11`):** đã chạy thực tế đầy đủ **`lint`**, **`unit test`** và **`build`** (kèm `typecheck` nếu tách riêng), **tự đọc kỹ toàn bộ log đầu ra (`stdout`/`stderr`) để kiểm tra mọi lỗi và cảnh báo bất thường**, và xử lý triệt để trước khi kết luận xong.
7. Không phá chức năng đã có.
8. Không phát sinh dependency/dịch vụ ngoài quyết định.
9. Tài liệu liên quan được cập nhật.
10. Kết quả chạy thực tế (lệnh đã chạy, exit code, tóm tắt log lỗi/cảnh báo nếu có) được ghi nhận trung thực; **tuyệt đối không tuyên bố hoàn thành hay Pass nếu chưa chạy thực tế hoặc chưa đọc log lỗi**.

---

## 16. Quy tắc làm việc của OpenCode/AI Agent

### 16.1. Trước khi thực hiện

- Đọc `AGENTS.md` và các tài liệu liên quan.
- Xác định task thuộc Documentation/Planning hay Implementation.
- Kiểm tra trạng thái git/workspace trước khi sửa nếu có mã nguồn.
- Không ghi đè file gốc hoặc xóa tài liệu mà chưa được yêu cầu.
- Đưa ra kế hoạch ngắn cho task lớn, nêu các file sẽ thay đổi và tiêu chí hoàn thành.

### 16.2. Documentation/Planning Mode

Nếu yêu cầu là rà soát đề cương, viết Blueprint, Decision Register, Test Plan hoặc Roadmap:

- Chỉ sửa tài liệu và sơ đồ cần thiết.
- Không tự bắt đầu code sản phẩm.
- Giữ bản gốc và tạo phiên bản mới khi được yêu cầu.
- Đồng bộ mọi thay đổi giữa các tài liệu.
- Không ghi thử nghiệm dự kiến thành kết quả đã thực hiện.

### 16.3. Implementation Mode

Chỉ triển khai code khi chủ dự án yêu cầu rõ ràng hoặc đã phê duyệt Blueprint tương ứng.

Khi code:

- Làm theo phase/task nhỏ; không sinh toàn bộ ứng dụng trong một lần.
- Trước mỗi phase, nêu file/luồng sẽ thay đổi và tiêu chí hoàn thành.
- Ưu tiên triển khai vertical slice nhỏ chạy được.
- **Cổng Xác minh Bắt buộc trước khi kết luận xong (`INV-11`):** Sau mỗi thay đổi mã nguồn, **bắt buộc** chạy đầy đủ `lint`, `unit test` và `build` (cùng `typecheck` nếu có script riêng) theo `package.json` thực tế của dự án, sau đó **tự đọc kỹ toàn bộ log lỗi/cảnh báo (`stdout` và `stderr`)** để phát hiện lỗi biên dịch, lỗi kiểu, test fail, warning nghiêm trọng hoặc lỗi runtime trong log. Chỉ được kết luận “xong” khi toàn bộ lệnh trả về thành công (exit code 0) và đã kiểm tra sạch log lỗi. Nếu có lệnh chưa chạy được do môi trường, phải báo rõ trạng thái *chưa xác minh*, không tự kết luận đã xong.
- Không nói đã chạy test/build/lint nếu chưa thực sự chạy.
- Không che giấu lỗi, không bỏ qua log lỗi hoặc bỏ qua test thất bại.
- Không sửa phạm vi để làm test dễ pass.
- Không thêm abstraction/framework chỉ để “kiến trúc đẹp”.
- Không thay đổi dependency hoặc lockfile ngoài phạm vi đã duyệt.

### 16.4. Chất lượng code

- Ưu tiên code dễ đọc, tên rõ nghĩa, module nhỏ và ranh giới trách nhiệm rõ.
- TypeScript strict; tránh `any` nếu không có lý do.
- Validate input ở server.
- Không tin dữ liệu client.
- Không lặp business rules ở nhiều nơi; có một nguồn xử lý chuẩn.
- Không để secret trong source, frontend hoặc log.
- Không dùng `console.log` để in audio, transcript, token hoặc dữ liệu cá nhân.
- Xử lý lỗi có cấu trúc; không nuốt lỗi.
- Không tạo fallback âm thầm làm thay đổi dữ liệu.

### 16.5. Cách báo cáo

Cuối mỗi task, báo cáo ngắn gọn:

1. Đã làm gì.
2. File nào đã tạo/sửa.
3. Quyết định nào thay đổi và lý do.
4. Kết quả thực tế của `lint`, `unit test`, `build` và kiểm tra log lỗi (`stdout`/`stderr`) — nêu rõ nếu có mục nào chưa thể chạy.
5. Vấn đề còn lại/đang chờ xác minh.
6. Việc tiếp theo được đề xuất.

Không tự nhận “hoàn hảo”, “100% tương thích”, “production-ready” hoặc “đã bảo mật” nếu chưa có bằng chứng kiểm thử tương ứng.

---

## 17. Nguồn tham khảo và tính trung thực

Khi xác minh thông tin kỹ thuật có thể thay đổi, ưu tiên tài liệu chính thức:

- Next.js documentation và release notes.
- React và TypeScript documentation.
- Tailwind CSS và Zod documentation.
- Supabase documentation.
- Vercel documentation, pricing và terms.
- Cloudflare Workers AI models, limits, pricing, JSON Mode và data usage.
- MDN Web Docs.
- WebKit release notes/bug tracker.
- Apple Developer Support về Web Apps/Add to Home Screen.

Mọi thông tin về phiên bản, quota, giá, điều khoản, vùng xử lý, model support và giới hạn nền tảng phải ghi ngày kiểm tra và liên kết nguồn.

Dùng nhãn rõ ràng:

- **VERIFIED:** đã xác minh bằng nguồn chính thức hoặc thử nghiệm có bằng chứng.
- **PROPOSED:** phương án đề xuất, chưa được khóa.
- **NEEDS PROTOTYPE:** phải thử trên thiết bị/tài khoản thực tế.
- **UNKNOWN:** chưa có đủ thông tin.
- **NEEDS SUPERVISOR CONFIRMATION:** cần GVHD/đơn vị phụ trách xác nhận.

Không bịa nguồn, phiên bản, model ID, kết quả test, quota, điều khoản hoặc số liệu.

---

## 18. Tài liệu chuẩn trong workspace

Duy trì tính nhất quán tuyệt đối giữa bộ tài liệu chuẩn sau:

- `AGENTS.md` — quy tắc nền tảng và ràng buộc làm việc cho AI agent.
- `SPEC.md` — đặc tả kỹ thuật và nghiệp vụ cốt lõi (kiến trúc, AI pipeline, quy tắc chuẩn hóa, DB/RLS, API contract, PWA).
- `DECISION_REGISTER.md` — sổ đăng ký quyết định (`D-xx`, `P-xx`, `S-xx`, `INV-xx`, `G1–G5`) kèm trạng thái và lý do.
- `IMPLEMENTATION_ROADMAP.md` — lộ trình triển khai 12 tuần tối ưu sớm theo từng phase/vertical slice và cổng kiểm soát.
- `TEST_PLAN.md` — ma trận kiểm thử chức năng, bảo mật RLS, thiết bị thật Android/iOS và giao thức đánh giá AI (100 clip + 50 câu biên + OOS + ablation + AB/BA).
- `docs/ĐỀ CƯƠNG LUẬN VĂN TỐT NGHIỆP_FINAL.docx` — đề cương luận văn tốt nghiệp đã đồng bộ phiên bản 1.2 theo kế hoạch mới.

Nếu có thay đổi về phạm vi, provider, cỡ mẫu hoặc kiến trúc, bắt buộc cập nhật đồng bộ `DECISION_REGISTER.md` và các tài liệu bị ảnh hưởng.

---

## 19. Nguyên tắc cuối cùng

**Làm đúng trước, làm đủ sau, chỉ tối ưu khi có bằng chứng.**

Mọi lựa chọn phải phục vụ các mục tiêu: Cross-platform PWA chạy được trên Android/iOS mục tiêu, AI xử lý tiếng Việt có kiểm soát, dữ liệu an toàn, chi phí không phát sinh, có thể kiểm thử và hoàn thành trong 12 tuần.

Khi phải lựa chọn giữa một giải pháp đơn giản đã được kiểm chứng và một giải pháp mới nhiều tính năng nhưng chưa rõ rủi ro, ưu tiên giải pháp đơn giản đã được kiểm chứng.

Không để AI agent tự mở rộng phạm vi, tự đổi stack, tự đổi provider, tự phát sinh chi phí hoặc tự quyết định thay chủ dự án/GVHD.

For unfamiliar or complex features, research existing open-source projects on GitHub before implementing. Compare their approaches, architecture, licenses, and trade-offs. Choose the most suitable solution for the current project instead of reinventing the wheel.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
