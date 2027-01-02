# Đặc tả Use Case và Bộ Sơ đồ Kỹ thuật (Ví Thông Minh)

Tài liệu này cung cấp đặc tả chính thức cho toàn bộ 4 tác nhân, 18 ca sử dụng (Use Cases) và bộ sơ đồ kỹ thuật draw.io chuẩn in ấn (gồm 19 sơ đồ trải đều Chương 3 đến Chương 5, tiêu biểu là cặp sơ đồ Use Case UML 2.5 tại [hinh_3_2_uc_overview.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_2_uc_overview.drawio) và [hinh_3_3_uc_ai_flow.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_3_uc_ai_flow.drawio), cùng các sơ đồ bổ sung `Hình 3.9` đến `Hình 3.14`, `Hình 4.2`, `Hình 4.3` và `Hình 5.4`).

---

## 1. Đặc tả tác nhân (Actors) và ma trận phân quyền

Bảng dưới đây mô tả bốn tác nhân tương tác với hệ thống cùng giới hạn quyền truy cập tương ứng.

| Tác nhân | Phân loại | Mô tả vai trò | Giới hạn phân quyền cốt lõi |
|---|---|---|---|
| **Người dùng (`User`)** | Chính (Con người) | Sinh viên hoặc người dùng cá nhân truy cập PWA trên Android Chrome hoặc Safari iOS để ghi chép, quản lý ngân sách, xem báo cáo và tham gia khảo sát AB/BA. | Chỉ đọc và ghi dữ liệu gắn với `user_id` của chính mình thông qua RLS (`INV-05`). Không truy cập được `/admin` hoặc `/api/admin/*` (`403 FORBIDDEN`). |
| **Quản trị viên (`Admin`)** | Chính (Con người) | Người vận hành truy cập giao diện PC (`/admin`) để quản lý tài khoản, vai trò, danh mục mặc định, mapping hệ thống và theo dõi `ai_logs`. | Vai trò lưu tách biệt ở bảng `user_roles`, xác thực qua hàm `is_admin()` phía máy chủ và cơ sở dữ liệu (`INV-06`). Không mặc định xem giao dịch cá nhân của người dùng. |
| **Tình nguyện viên nghiên cứu (`Research Participant`)** | Phụ (Con người) | Người từ 18 tuổi trở lên truy cập liên kết `/research` để đóng góp giọng nói phục vụ đánh giá và có thể rút dữ liệu bằng mã rút lui tại `/research/withdraw`. | Dùng phiên ẩn danh Supabase Anonymous Sign-In; chỉ thao tác khi cờ `RESEARCH_COLLECTION_ENABLED=true`. Không có quyền đọc dữ liệu của người tham gia khác. |
| **Hệ thống AI và hạ tầng ngoài (`Cloudflare Workers AI`, `Supabase`)** | Phụ (Hệ thống) | Cloudflare thực hiện suy luận STT và LLM theo yêu cầu đồng bộ; Supabase quản lý xác thực JWT, PostgreSQL + RLS và kho lưu trữ tệp riêng tư. | Chỉ giao tiếp phía máy chủ Vercel Functions qua khóa bí mật không lộ ra client (`SEC-05`). Không tự ghi giao dịch tài chính khi chưa có xác nhận (`INV-01`). |

---

## 2. Danh mục tổng hợp 18 Use Cases (`UC-01` đến `UC-18`)

Sơ đồ Use Case tổng quát được trình bày ở Hình 3.2 ([hinh_3_2_uc_overview.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_2_uc_overview.drawio)) với đầy đủ 18 ca sử dụng (`UC-01` đến `UC-18`) chia thành 7 gói nghiệp vụ và 4 nhóm tác nhân (gồm hai tác nhân hệ thống `«system»` Cloudflare Workers AI và Supabase). Sơ đồ phân rã cụm nhập giao dịch AI nằm ở Hình 3.3 ([hinh_3_3_uc_ai_flow.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_3_uc_ai_flow.drawio)), tách các bước nội bộ STT/LLM ra khỏi danh sách Use Case để giữ đúng góc nhìn mục tiêu người dùng: `UC-03` và `UC-04` cùng `«include»` ca phân tích và tạo bản nháp, trong khi `UC-04` (khi sửa transcript), `UC-06` (khi mất mạng), hỏi làm rõ/từ chối và chọn danh mục khi xung đột là các quan hệ `«extend»`. Các phân hệ quản lý thu chi, quản trị PC và thực nghiệm được minh họa tách biệt ở Hình 3.9 ([hinh_3_9_uc_finance_core.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_9_uc_finance_core.drawio), chỉ gồm người dùng cá nhân với 3 quan hệ `«extend»`) và Hình 3.10 ([hinh_3_10_uc_admin_research.drawio](file:///f:/HOC%20TAP/LUAN%20VAN%20-%20Co%20Tram/Coding/Smart_Wallet/docs/thesis/diagrams/hinh_3_10_uc_admin_research.drawio), tách hai ranh giới độc lập). Bảng sau ánh xạ toàn bộ 18 Use Cases với tuyến giao diện, API và bất biến liên quan.

| Nhóm nghiệp vụ | Mã UC | Tên Use Case | Tác nhân | Route / API chính | Bất biến / Quyết định | Mức đặc tả |
|---|---|---|---|---|---|---|
| 1. Xác thực & PWA | `UC-01` | Đăng nhập và đăng xuất | User, Admin | `/login`, `/api/auth/me` | `INV-05`, `D-13` | Tóm tắt |
| 1. Xác thực & PWA | `UC-02` | Cài đặt PWA và xem hướng dẫn ngoại tuyến | User | `/manifest.webmanifest`, `/sw.js`, `/offline` | `INV-08`, `D-02` | Tóm tắt |
| 2. Nhập giao dịch AI | `UC-03` | Nhập giao dịch bằng giọng nói (3 đến 7 giây) | User, Cloudflare, Supabase | `/app/voice`, `POST /api/ai/parse-voice` | `INV-01`, `INV-07`, `INV-09` | Chi tiết đầy đủ |
| 2. Nhập giao dịch AI | `UC-04` | Nhập câu chữ dự phòng hoặc phân tích lại transcript | User, Cloudflare, Supabase | `/app/voice`, `POST /api/ai/parse-text` | `INV-01`, `INV-02`, `INV-03` | Chi tiết đầy đủ |
| 2. Nhập giao dịch AI | `UC-05` | Xem, sửa, xử lý làm rõ/xung đột và xác nhận lưu bản nháp | User, Supabase | `/app/voice`, `POST /api/transactions/confirm` | `INV-01`, `INV-04`, `D-09`, `D-10` | Chi tiết đầy đủ |
| 2. Nhập giao dịch AI | `UC-06` | Lưu tạm bản nháp ngoại tuyến và gửi lại thủ công | User | IndexedDB, `POST /api/ai/parse-text` | `INV-04`, `INV-08` | Chi tiết đầy đủ |
| 3. Quản lý giao dịch | `UC-07` | Xem, lọc và tìm kiếm giao dịch | User | `/app/transactions`, `GET /api/transactions` | `INV-03`, `INV-05` | Tóm tắt |
| 3. Quản lý giao dịch | `UC-08` | Thêm tay, sửa và xóa giao dịch | User | `/app/transactions`, `POST/PATCH/DELETE /api/transactions` | `INV-02`, `INV-03`, `INV-05` | Tóm tắt |
| 4. Danh mục, Mapping & Ngân sách | `UC-09` | Quản lý danh mục cá nhân theo whitelist | User | `/app/categories`, `/api/categories` | `INV-05` | Tóm tắt |
| 4. Danh mục, Mapping & Ngân sách | `UC-10` | Quản lý bảng ánh xạ `merchant/keyword` và cờ xung đột | User, Admin, Supabase | `/app/categories`, `/api/mappings`, `/api/admin/mappings` | `D-10`, `INV-05`, `INV-06` | Chi tiết đầy đủ |
| 4. Danh mục, Mapping & Ngân sách | `UC-11` | Thiết lập ngân sách tháng và cảnh báo 80% / 100% | User | `/app/budgets`, `/api/budgets` | `INV-03`, `INV-05` | Tóm tắt |
| 5. Thống kê & Báo cáo | `UC-12` | Xem thống kê tổng quan và biểu đồ tháng | User | `/app/reports`, `GET /api/reports/summary` | `INV-03`, `INV-05` | Tóm tắt |
| 5. Thống kê & Báo cáo | `UC-13` | Xuất báo cáo CSV an toàn | User | `GET /api/reports/export-csv` | `D-14`, `INV-05` | Tóm tắt |
| 6. Quản trị PC tối giản | `UC-14` | Quản lý tài khoản và phân quyền vai trò | Admin | `/admin`, `/api/admin/users` | `INV-06`, `D-13` | Tóm tắt |
| 6. Quản trị PC tối giản | `UC-15` | Quản lý danh mục mặc định và rà soát mapping hệ thống | Admin | `/admin`, `/api/admin/categories`, `/api/admin/mappings` | `INV-06`, `D-10` | Tóm tắt |
| 6. Quản trị PC tối giản | `UC-16` | Theo dõi nhật ký `ai_logs` và các ca lỗi | Admin | `/admin`, `/api/admin/ai-logs` | `INV-06`, `INV-07` | Tóm tắt |
| 7. Nghiên cứu & Đánh giá | `UC-17` | Thu thập clip kèm đồng thuận A/B và rút dữ liệu | Research Participant, Supabase | `/research`, `/research/withdraw`, `/api/research/*` | `D-15`, `S-03`, `S-04` | Chi tiết đầy đủ |
| 7. Nghiên cứu & Đánh giá | `UC-18` | Thực hiện khảo sát người dùng AB/BA (RQ3) | User, Supabase | `/app/study`, `POST /api/study/log` | `INV-10` | Tóm tắt |

---

## 3. Đặc tả chi tiết 6 Use Case trọng tâm

### 3.1. `UC-03`: Nhập giao dịch bằng giọng nói (3 đến 7 giây)

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Chuyển một câu nói tiếng Việt ngắn chứa một giao dịch thành bản nháp có cấu trúc thông qua hai tầng AI tách biệt và bộ quy tắc xác định, không tự động lưu vào cơ sở dữ liệu. |
| **Tác nhân** | Chính: Người dùng (`User`). Phụ: Cloudflare Workers AI (`STTProvider`, `ExtractionProvider`), Supabase (`Auth`, `PostgreSQL`). |
| **Tiền điều kiện** | Người dùng đã đăng nhập, thiết bị kết nối Internet qua HTTPS, trình duyệt hỗ trợ `getUserMedia()` và `MediaRecorder`. |
| **Hậu điều kiện** | Một bản nháp ở trạng thái `ready_for_review`, `needs_clarification` hoặc `rejected` được hiển thị; một dòng metadata sạch PII được ghi vào `ai_logs`. Chưa có dòng nào được ghi vào `transactions` (`INV-01`). |
| **Bất biến liên quan** | `INV-01`, `INV-02`, `INV-03`, `INV-07`, `INV-09`, `D-07`, `D-08`, `D-09`, `D-10`, `D-12`. |

**Luồng sự kiện chính:**
1. Người dùng mở `/app/voice` và chủ động nhấn nút ghi âm. Hệ thống sinh một UUID `request_id` mới.
2. Trình duyệt kiểm tra HTTPS và `MediaRecorder.isTypeSupported()`, sau đó mới xin quyền microphone (`channelCount = 1`, `noiseSuppression = true`, `autoGainControl = true`, `128 kbps`, warm-up `180 ms`).
3. Hệ thống hiển thị sóng âm 16 cột trực tiếp và đếm thời gian ghi âm (mục tiêu 3 đến 7 giây; trên trình duyệt PC/Desktop có thêm hộp phụ đề xem trước trực tiếp, còn trên di động tắt `SpeechRecognition` song song để chống tranh chấp micro; tự dừng mềm tại giới hạn cấu hình và giữ đuôi ngắn `100 ms`).
4. Khi người dùng dừng ghi, ứng dụng giải phóng toàn bộ `MediaStreamTrack`, giải mã và chuyển tệp sang WAV PCM 16-bit đơn kênh ở tần số `16 kHz`, khử lệch một chiều DC, cắt khoảng lặng thừa kẹp an toàn trong `[850 ms, 9.950 ms]` và chuẩn hóa biên độ có kiểm soát theo độ ồn môi trường.
5. Client kiểm tra kích thước không rỗng và không vượt `2 MB`, tạo URL phát lại tạm trong RAM rồi gửi `POST /api/ai/parse-voice` kèm tệp âm thanh, `request_id` và `client_duration_ms`.
6. Route Handler xác thực phiên JWT bằng `getClaims()`, kiểm tra kích thước, thời lượng và chữ ký nhị phân magic bytes (WebM, MP4/M4A, OGG, WAV).
7. Backend gọi `CloudflareSTTProvider` (`@cf/openai/whisper-large-v3-turbo`) với `task = "transcribe"`, `language = "vi"`, `vad_filter = true` và `initial_prompt` chứa từ vựng chi tiêu tiếng Việt.
8. Backend gửi `transcript` và danh sách whitelist danh mục tới `CloudflareExtractionProvider` (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `temperature = 0`, `max_tokens = 220`, `json_schema` `v1.1`).
9. Backend kiểm tra phản hồi bằng Zod (thử lại tối đa 1 lần nếu sai lược đồ), sau đó chạy `applyDeterministicRules`: chuẩn hóa số tiền và từ lóng theo `config/lexicon_v1.json`, chuẩn hóa ngày và thứ trong tuần theo múi giờ `Asia/Ho_Chi_Minh`, nâng `AMBIGUOUS_DATE` lên `extract` nếu server đã giải được ngày `exact`, ánh xạ danh mục theo ưu tiên `merchant > keyword`, gắn cờ xung đột nếu cần và chuẩn hóa động từ khẩu ngữ trong ghi chú.
10. Backend ghi metadata sạch PII vào `ai_logs` và trả bản nháp cho client để tiếp tục `UC-05`.

**Luồng thay thế:**
- `A1` (Chỉnh sửa transcript): Ở bước xem bản nháp, người dùng sửa trực tiếp câu gỡ băng và nhấn nút phân tích lại, chuyển sang `UC-04` để bỏ qua bước gọi lại STT.
- `A2` (Chuyển câu chữ dự phòng): Khi người dùng thấy micro hoặc STT không thuận tiện nhưng còn mạng, người dùng chuyển sang tab nhập câu chữ (`UC-04`).

**Luồng ngoại lệ:**
- `E1` (Từ chối hoặc thu hồi quyền micro): Dừng luồng ghi, hiển thị hướng dẫn bật lại quyền trên Android Chrome hoặc iOS Safari và gợi ý nhập câu chữ (`UC-04`).
- `E2` (Tệp lỗi, giả mạo MIME hoặc vượt 2 MB): Trả `400 AUDIO_EMPTY`, `400 INVALID_AUDIO_MIME` hoặc `413 AUDIO_TOO_LARGE`; không gọi AI.
- `E3` (Hết hạn mức miễn phí Cloudflare): Khi provider trả HTTP `429` hoặc mã `3036`, server dừng gọi AI, trả `503 PROVIDER_QUOTA_EXCEEDED`, hiển thị cảnh báo và mở ô nhập tay/nhập chữ (không tự chuyển provider trả phí).
- `E4` (JSON sai sau retry hoặc quá thời gian): Ghi `ai_logs` nhóm lỗi kỹ thuật `(d)`, trả `SCHEMA_VALIDATION_FAILED` hoặc lỗi upstream và giữ lối nhập tay.
- `E5` (Mất mạng hoàn toàn): Không gọi API; gợi ý chuyển sang `UC-06` để lưu tạm bản nháp ngoại tuyến.

---

### 3.2. `UC-04`: Nhập câu chữ dự phòng hoặc phân tích lại transcript

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Cho phép trích xuất giao dịch có cấu trúc từ văn bản tiếng Việt khi không dùng được micro, khi STT nhận sai một vài âm tiết, hoặc khi gửi lại bản nháp ngoại tuyến. |
| **Tác nhân** | Chính: Người dùng (`User`). Phụ: Cloudflare Workers AI (`ExtractionProvider`), Supabase (`Auth`, `PostgreSQL`). |
| **Tiền điều kiện** | Người dùng đã đăng nhập và có kết nối Internet; câu mô tả có độ dài từ 2 đến 300 ký tự. |
| **Hậu điều kiện** | Trả cùng định dạng bản nháp như `UC-03` (`ready_for_review`, `needs_clarification`, `rejected`) và ghi một dòng metadata vào `ai_logs`. Chưa tạo giao dịch trong `transactions`. |
| **Bất biến liên quan** | `INV-01`, `INV-02`, `INV-03`, `INV-07`, `D-09`, `D-10`. |

**Luồng sự kiện chính:**
1. Người dùng nhập câu giao dịch tiếng Việt (hoặc chỉnh sửa `transcript` sẵn có trên màn hình bản nháp) và nhấn gửi phân tích.
2. Client giữ nguyên `request_id` (nếu là phân tích lại hoặc gửi từ bản nháp ngoại tuyến) hoặc sinh UUID mới, gửi `POST /api/ai/parse-text`.
3. Backend xác thực JWT bằng `getClaims()`, kiểm tra schema Zod đầu vào (`text` 2 đến 300 ký tự, `request_id` dạng UUID, `captured_at` hợp lệ).
4. Backend bỏ qua `STTProvider` và chạy thẳng từ `ExtractionProvider` đến `applyDeterministicRules` giống bước 8 đến bước 10 của `UC-03`.
5. Trả kết quả bản nháp cho người dùng thực hiện `UC-05`.

**Luồng ngoại lệ:**
- `E1` (Chuỗi nhập rỗng hoặc vượt 300 ký tự): Trả `400 VALIDATION_ERROR`.
- `E2` (Hết hạn mức AI): Trả `503 PROVIDER_QUOTA_EXCEEDED` và hướng dẫn người dùng chuyển sang nhập tay tại `/app/transactions`.
- `E3` (Câu chứa nhiều giao dịch hoặc không phải giao dịch): Trả `outcome = "reject"` kèm mã `MULTIPLE_TRANSACTIONS` hoặc `NOT_A_TRANSACTION` và hướng dẫn tách câu.

---

### 3.3. `UC-05`: Xem, chỉnh sửa, xử lý làm rõ/xung đột và xác nhận lưu bản nháp

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Bảo đảm cơ chế con người trong vòng lặp (`human-in-the-loop`): người dùng luôn kiểm soát cuối cùng trước khi ghi giao dịch và hệ thống không bao giờ tạo bản ghi trùng khi retry. |
| **Tác nhân** | Chính: Người dùng (`User`). Phụ: Supabase (`PostgreSQL + RLS`). |
| **Tiền điều kiện** | Đã có bản nháp hợp lệ từ `UC-03` hoặc `UC-04` (trạng thái `ready_for_review` hoặc `needs_clarification`). |
| **Hậu điều kiện** | Đúng một dòng giao dịch duy nhất được lưu trong `transactions` ứng với cặp `(user_id, request_id)`; bản ghi `ai_logs` tương ứng được cập nhật danh sách trường người dùng đã sửa (`edited_fields`); bản nháp tạm và URL phát lại trong RAM được giải phóng. |
| **Bất biến liên quan** | `INV-01`, `INV-02`, `INV-03`, `INV-04`, `INV-05`, `INV-07`, `D-10`. |

**Luồng sự kiện chính:**
1. Hệ thống hiển thị bản nháp gồm loại giao dịch (`Chi tiêu` hoặc `Thu nhập`), số tiền định dạng dấu chấm phần ngàn kèm hậu tố `VND` (ví dụ `50.000 VND`), danh mục, ngày giao dịch (hoặc ô đánh dấu `Chưa xác định ngày`), ghi chú đã chuẩn hóa và các cảnh báo nghiệp vụ nếu có (ví dụ ngoài ngưỡng `1.000` đến `10.000.000 VND`).
2. Nếu bản nháp có cờ `mappingConflict = true`, hệ thống hiển thị các danh mục ứng viên xung đột để người dùng chọn một danh mục cuối cùng.
3. Nếu bản nháp ở trạng thái `needs_clarification`, hệ thống hiển thị câu hỏi làm rõ (`clarificationQuestion`) để người dùng bổ sung số tiền, loại giao dịch hoặc ngày hợp lệ.
4. Người dùng kiểm tra, chỉnh sửa nếu cần (hệ thống tự ghi nhận tên các trường đã sửa vào `edited_fields`, không lưu nội dung cũ hay transcript).
5. Người dùng nhấn nút **Xác nhận lưu**. Client phân tích số tiền bằng `parseVndInput()` về số nguyên dương `VND` và gửi `POST /api/transactions/confirm` kèm `request_id`.
6. Server xác thực phiên JWT, kiểm tra Zod (số tiền nguyên dương, ngày không nằm ở tương lai, trạng thái ngày nhất quán `exact`/`unknown`), sau đó chèn bản ghi vào `transactions` với khóa `UNIQUE (user_id, request_id)`.
7. Nếu chèn mới thành công, server cập nhật `edited_fields` vào `ai_logs` và trả `201 Created` (`idempotentReplay: false`).
8. UI thông báo lưu thành công, giải phóng bản ghi âm tạm trong RAM và cho phép bắt đầu giao dịch mới.

**Luồng thay thế:**
- `A1` (Người dùng hủy bỏ bản nháp): Client xóa trạng thái nháp và giải phóng audio RAM; không có bản ghi nào được tạo trong `transactions`.
- `A2` (Xác nhận lặp do double click hoặc retry sau timeout): Cơ sở dữ liệu trả lỗi duy nhất `23505`; server đọc lại dòng giao dịch đã tồn tại theo `(user_id, request_id)` và trả `200 OK` (`idempotentReplay: true`), không tạo dòng thứ hai.

**Luồng ngoại lệ:**
- `E1` (Số tiền bằng 0, âm hoặc rỗng): Chặn ở cả client và server (`400 VALIDATION_ERROR`).
- `E2` (Ngày chọn nằm trong tương lai): Server chặn theo múi giờ `Asia/Ho_Chi_Minh` (`FUTURE_DATE_BLOCKED`).
- `E3` (Mất mạng khi đang xác nhận lưu): Giữ nguyên màn hình bản nháp và `request_id` để người dùng nhấn xác nhận lại an toàn.

---

### 3.4. `UC-06`: Lưu tạm bản nháp ngoại tuyến và gửi lại thủ công

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Bảo vệ dữ liệu nhập liệu câu chữ của người dùng khi mất kết nối Internet hoàn toàn mà không tự động gửi hàng loạt hay cache dữ liệu nhạy cảm bằng Service Worker. |
| **Tác nhân** | Chính: Người dùng (`User`). |
| **Tiền điều kiện** | Thiết bị đang ngoại tuyến (`navigator.onLine === false` hoặc yêu cầu mạng thất bại). |
| **Hậu điều kiện** | Bản nháp câu chữ kèm `request_id` được lưu cục bộ trong IndexedDB với TTL tối đa `24 giờ` và nhãn `Chưa đồng bộ`; không lưu audio Blob lâu dài và không tự gửi khi mạng phục hồi. |
| **Bất biến liên quan** | `INV-04`, `INV-08`. |

**Luồng sự kiện chính:**
1. Hệ thống phát hiện trạng thái mất mạng và hiển thị thanh thông báo ngoại tuyến (tắt lời gọi AI trực tiếp).
2. Người dùng nhập câu chữ mô tả giao dịch và lưu tạm vào hàng đợi cục bộ IndexedDB (sinh `request_id` cố định và dấu thời gian hết hạn `expiresAt = createdAt + 24h`).
3. Khi người dùng mở lại `/app/voice`, hệ thống tự dọn các bản nháp quá hạn 24 giờ và hiển thị danh sách bản nháp còn hạn với nhãn `Chưa đồng bộ`.
4. Khi mạng trở lại, người dùng chủ động nhấn nút **Gửi lại** trên từng bản nháp; ứng dụng gọi `POST /api/ai/parse-text` giữ nguyên `request_id` ban đầu để chống tạo trùng giao dịch.
5. Sau khi người dùng xác nhận lưu hoặc nhấn xóa thủ công, bản nháp ngoại tuyến tương ứng bị xóa khỏi IndexedDB.

**Luồng ngoại lệ:**
- `E1` (Bản nháp quá 24 giờ): Tự động xóa khi khởi tạo và thông báo số lượng bản nháp hết hạn nếu có.

---

### 3.5. `UC-10`: Quản lý bảng ánh xạ `merchant/keyword` và phát hiện xung đột

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Duy trì bộ quy tắc ánh xạ xác định phục vụ trực tiếp cho tầng phân loại danh mục của pipeline AI và thí nghiệm ablation (`B2` so với `B3`). |
| **Tác nhân** | Chính: Người dùng (`User`) đối với quy tắc cá nhân; Quản trị viên (`Admin`) đối với quy tắc mặc định hệ thống. Phụ: Supabase (`PostgreSQL + RLS`). |
| **Tiền điều kiện** | Tác nhân đã đăng nhập đúng quyền (`User` cho `/api/mappings`, `Admin` kiểm tra `is_admin()` cho `/api/admin/mappings`). |
| **Hậu điều kiện** | Quy tắc ánh xạ mới được lưu trong `category_mappings`, không ảnh hưởng ngược tới số tiền hoặc ngày giao dịch của các bản nháp tương lai. |
| **Bất biến liên quan** | `D-10`, `INV-05`, `INV-06`. |

**Luồng sự kiện chính:**
1. Tác nhân mở màn hình quản lý danh mục và ánh xạ (`/app/categories` hoặc `/admin`).
2. Hệ thống hiển thị danh sách `250` quy tắc mặc định (từ `0002_seed_defaults.sql` và `0006_expand_fuel_regional_mappings.sql`) cùng các quy tắc cá nhân (với `User`), phân biệt rõ loại `merchant` (ưu tiên 1) và `keyword` (ưu tiên 2).
3. Tác nhân thêm mới, chỉnh sửa hoặc xóa một quy tắc gồm `match_type` (`merchant` hoặc `keyword`), `pattern` (từ khóa tiếng Việt) và `category_id` thuộc whitelist.
4. Khi pipeline AI chạy ở `UC-03` hoặc `UC-04`, bộ ánh xạ `resolveCategory()` khớp `merchant` trước `keyword` theo ranh giới từ Unicode tiếng Việt (`(?<![\p{L}\p{N}])`).
5. Nếu từ hai quy tắc cùng mức ưu tiên khớp tới các danh mục khác nhau, hệ thống đặt `mappingConflict = true` và liệt kê toàn bộ ứng viên để người dùng chọn tại `UC-05`.

**Luồng ngoại lệ:**
- `E1` (Từ khóa rỗng hoặc danh mục không thuộc whitelist cùng loại thu/chi): Trả `400 VALIDATION_ERROR`.
- `E2` (Người dùng thường cố gọi `/api/admin/mappings`): Trả `403 FORBIDDEN`.

---

### 3.6. `UC-17`: Thu thập clip giọng nói nghiên cứu kèm đồng thuận A/B và rút dữ liệu

| Thuộc tính | Nội dung đặc tả |
|---|---|
| **Mục tiêu** | Thu thập bộ dữ liệu giọng nói 100 clip (50 dev / 50 test speaker-disjoint) tuân thủ nguyên tắc giả danh hóa, đồng thuận tách biệt và quyền rút dữ liệu. |
| **Tác nhân** | Chính: Tình nguyện viên nghiên cứu (`Research Participant`). Phụ: Supabase (`Anonymous Auth`, schema `research`, bucket private `research-audio`). |
| **Tiền điều kiện** | Cờ môi trường máy chủ `RESEARCH_COLLECTION_ENABLED=true` (chỉ bật sau khi GVHD xác nhận `S-02`, `S-03`, `S-04`). |
| **Hậu điều kiện** | Nếu chọn đủ Đồng thuận A và B, clip được lưu vào bucket riêng tư `research-audio` và bản ghi siêu dữ liệu giả danh hóa lưu tại schema `research` kèm mã rút lui riêng. Nếu chỉ chọn A, audio bị xóa ngay sau xử lý và không đưa vào tập nghiên cứu. |
| **Bất biến liên quan** | `D-11`, `D-15`, `S-02`, `S-03`, `S-04`. |

**Luồng sự kiện chính:**
1. Tình nguyện viên mở `/research`. Client kiểm tra `GET /api/research/status`.
2. Người tham gia xác nhận từ 18 tuổi trở lên, đọc rõ thông tin nhà cung cấp xử lý, khu vực dữ liệu và thời hạn lưu (30 ngày sau bảo vệ).
3. Người tham gia tích chọn riêng Đồng thuận A (bắt buộc để xử lý dịch vụ STT/LLM) và Đồng thuận B (tùy chọn để giữ audio, transcript và nhãn vào bộ dữ liệu nghiên cứu).
4. Hệ thống khởi tạo phiên ẩn danh qua `POST /api/research/session` (không thu họ tên, email, số điện thoại hay dữ liệu tài chính thật) và phân ngẫu nhiên 10 câu từ ngân hàng `dev` hoặc `test`.
5. Người tham gia ghi âm và gửi từng clip qua `POST /api/research/submit`; hệ thống cấp mã người tham gia giả danh và mã rút lui riêng.
6. Khi muốn rút dữ liệu, người tham gia mở `/research/withdraw`, nhập mã rút lui (`POST /api/research/withdraw`) để tạo yêu cầu xóa dữ liệu trong tối đa 7 ngày làm việc và theo dõi trạng thái xử lý.

**Luồng ngoại lệ:**
- `E1` (Cổng đang khóa do chưa có xác nhận `S-03`/`S-04`): `GET /api/research/status` trả `enabled: false`; các endpoint `POST /api/research/session` và `/submit` trả `503 SERVICE_NOT_CONFIGURED`.
- `E2` (Không chọn Đồng thuận A hoặc chưa xác nhận đủ 18 tuổi): Chặn tạo phiên và không bật microphone.
- `E3` (Mã rút lui không tồn tại): Trả lỗi rõ ràng mà không tiết lộ thông tin của người tham gia khác.

---

## 4. Đặc tả tóm tắt 12 Use Case còn lại

| Mã UC | Tên Use Case | Tiền điều kiện | Luồng tóm tắt | Ngoại lệ / Ràng buộc chính |
|---|---|---|---|---|
| `UC-01` | Đăng nhập và đăng xuất | Có tài khoản cấp qua Supabase Admin API (`email_confirm: true`). | Nhập email và mật khẩu tại `/login`; server thiết lập cookie SSR qua `proxy.ts` và xác thực bằng `getClaims()`; đăng xuất xóa phiên. | Sai mật khẩu báo lỗi chung không lộ tài khoản tồn tại; chưa đăng nhập truy cập `/app/*` bị chuyển về `/login`. |
| `UC-02` | Cài đặt PWA và xem hướng dẫn ngoại tuyến | Truy cập qua HTTPS trên Android Chrome hoặc Safari iOS. | Trình duyệt đọc `manifest.webmanifest` và đăng ký `public/sw.js` (chỉ cache app shell tĩnh); iOS hiển thị hướng dẫn `Add to Home Screen`; mất mạng mở `/offline`. | Tuyệt đối không cache `/api/*`, `/admin`, `/research`, audio, transcript hoặc signed URL (`INV-08`). |
| `UC-07` | Xem, lọc và tìm kiếm giao dịch | Đã đăng nhập. | Tải danh sách giao dịch tháng hiện hành, lọc theo tháng, loại, danh mục, trạng thái ngày (`exact` hoặc `unknown`) và từ khóa ghi chú. | Giao dịch `date_status = 'unknown'` hiển thị thành khối riêng, không cộng vào tổng tháng (`INV-03`). |
| `UC-08` | Thêm tay, sửa và xóa giao dịch | Đã đăng nhập. | Mở biểu mẫu thêm hoặc sửa tại `/app/transactions`, nhập số tiền định dạng dấu chấm phần ngàn (`VND`), chọn danh mục, ngày và ghi chú; xác nhận trước khi xóa. | Chặn số tiền `<= 0` và ngày tương lai; xóa yêu cầu bước xác nhận trực tiếp trên giao diện. |
| `UC-09` | Quản lý danh mục cá nhân theo whitelist | Đã đăng nhập. | Xem 12 danh mục mặc định và tạo, sửa hoặc xóa danh mục cá nhân (`expense` hoặc `income`). | Không cho phép người dùng thường xóa hoặc sửa 12 danh mục mặc định hệ thống. |
| `UC-11` | Thiết lập ngân sách tháng và cảnh báo 80% / 100% | Đã đăng nhập. | Đặt hạn mức tháng (`YYYY-MM`) theo danh mục chi; hệ thống tính phần trăm đã chi và hiển thị nhãn an toàn, cảnh báo `>= 80%` hoặc vượt `100%`. | Chỉ cộng các khoản chi đã xác nhận có `date_status = 'exact'`; không cộng `unknown` hay thu nhập (`INV-03`). |
| `UC-12` | Xem thống kê tổng quan và biểu đồ tháng | Đã đăng nhập. | Tổng hợp tổng thu, tổng chi, chênh lệch tháng, biểu đồ chi tiêu theo danh mục và biến động thu/chi theo ngày. | Khối `unknown` được thống kê riêng kèm lưu ý không cộng vào tổng tháng (`INV-03`). |
| `UC-13` | Xuất báo cáo CSV an toàn | Đã đăng nhập. | Chọn tháng và tải `GET /api/reports/export-csv?month=YYYY-MM`; backend chỉ truy vấn dữ liệu của người dùng hiện tại, chèn 3 byte UTF-8 BOM (`EF BB BF`) và escape ký tự đầu dòng `=`, `+`, `-`, `@`, `\t`, `\r`. | Chống CSV Formula Injection và lỗi font tiếng Việt khi mở bằng Microsoft Excel (`D-14`). |
| `UC-14` | Quản lý tài khoản và phân quyền vai trò | Đã đăng nhập với quyền `Admin` (`is_admin()`). | Xem danh sách tài khoản, tạo tài khoản mới qua Admin API và cập nhật vai trò trong bảng `user_roles`. | User thường gọi `/api/admin/users` bị chặn `403 FORBIDDEN`; chặn tự hạ quyền chính mình nếu làm mất admin cuối. |
| `UC-15` | Quản lý danh mục mặc định và rà soát mapping hệ thống | Đã đăng nhập với quyền `Admin`. | Tạo hoặc cập nhật danh mục mặc định (`user_id = NULL, is_default = true`) và rà soát quy tắc ánh xạ toàn hệ thống cùng cờ xung đột. | Kiểm tra chặt `is_admin()` phía server (`INV-06`). |
| `UC-16` | Theo dõi nhật ký `ai_logs` và các ca lỗi | Đã đăng nhập với quyền `Admin`. | Xem độ trễ `p50/p95`, tỷ lệ mã lỗi, provider/model, `prompt_version`, `schema_version`, nhóm kết quả và `edited_fields`. | Không bao giờ hiển thị hoặc lưu audio thô, transcript, email/PII hay signed URL (`INV-07`). |
| `UC-18` | Thực hiện khảo sát người dùng AB/BA (RQ3) | Đã đăng nhập tại `/app/study`. | Chọn mã `U-01..U-10` và thứ tự nhóm `AB` hoặc `BA`; thực hiện 5 tác vụ `T1..T5` bằng cả nhập tay và giọng nói AI; hoàn tất bảng hỏi Likert 5 câu; log ghi vào `research.user_study_trials` và `user_study_surveys` (kèm xuất CSV cục bộ). | Quyền đọc/ghi schema `research` chỉ cấp cho `service_role`; `anon` và `authenticated` bị chặn `42501`. |

---

## 5. Bộ 8 sơ đồ kỹ thuật chuẩn (Mermaid)

### 5.1. Hình 3.1: Kiến trúc tổng thể và bốn biên tin cậy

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

### 5.2. Hình 3.4: Sơ đồ hoạt động luồng nhập giao dịch AI và quy tắc 3 nhánh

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

### 5.3. Hình 3.5: Sơ đồ tuần tự luồng Voice AI và xác nhận lưu idempotent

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

### 5.4. Hình 3.6: Sơ đồ máy trạng thái vòng đời bản nháp giao dịch AI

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

### 5.5. Hình 3.7: Sơ đồ lớp kiến trúc Adapter và bộ quy tắc xác định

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

### 5.6. Hình 3.8: Sơ đồ thực thể kết hợp vật lý (ERD) hai schema `public` và `research`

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

### 5.7. Hình 4.1: Luồng tiền xử lý âm thanh WAV PCM 16 kHz trên trình duyệt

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

### 5.8. Hình 5.1: Sơ đồ giao thức đánh giá tách tầng và khóa Gate 5

```mermaid
flowchart TD
    POOL["Ngân hàng dữ liệu đánh giá (D-11)"]
    POOL --> DEV["Tập Dev (5 người / 50 clip)\nTinh chỉnh prompt, lexicon, mapping"]
    POOL --> TEST["Tập Test giữ kín (5 người / 50 clip)\nSpeaker-disjoint, khóa cứng INV-10"]
    POOL --> EDGE["Tập biên (50 câu văn bản)\nBáo cáo riêng"]
    POOL --> OOS["Tập ngoài phạm vi (20 câu OOS)\nBáo cáo riêng"]

    DEV --> FREEZE["Đóng băng tại Gate 5\n(Commit SHA, model, prompt, schema, lexicon)"]
    TEST --> FREEZE
    FREEZE --> RQ1["RQ1: Tầng STT\nWER âm tiết, CER, Amount EM"]
    FREEZE --> RQ2["RQ2: Tầng Trích xuất & Ablation\nB0 -> B1 -> B2 -> B3 (Macro-F1, Exact-match)"]
    FREEZE --> E2E["Đầu-cuối 50 clip\n4 nhóm (a)(b)(c)(d), latency p50/p95"]
    EDGE --> REP["Bảng kết quả bổ sung tách biệt"]
    OOS --> REP
    RQ3["Khảo sát người dùng AB/BA\n(5-10 người, /app/study)"] --> DESC["Thống kê mô tả Median (IQR), Mean (SD)"]
```
