# Chương 2. Cơ sở lý thuyết và công nghệ

## 2.1. Ứng dụng web tiến bộ (PWA) và thu âm đa nền tảng

Progressive Web App (PWA) cho phép phân phối một cơ sở mã web duy nhất có thể cài đặt lên màn hình chính điện thoại thông qua Web App Manifest và vận hành ổn định hơn trên mạng di động nhờ Service Worker. Trong ứng dụng quản lý tài chính cá nhân, chiến lược lưu đệm (caching) phải đặt bảo mật lên trên khả năng ngoại tuyến mở rộng. Vì vậy, Service Worker của đề tài chỉ lưu đệm bộ khung tĩnh của ứng dụng (app shell gồm trang ngoại tuyến, manifest, biểu tượng và tệp tĩnh đã đóng gói), tuyệt đối không lưu đệm phản hồi API, trang quản trị, âm thanh, bản gỡ băng hay đường dẫn ký tạm thời.

Đối với chức năng thu âm trên trình duyệt di động, đề tài không sử dụng Web Speech API làm tầng nhận dạng chính do mức độ hỗ trợ và chất lượng tiếng Việt không đồng đều giữa các trình duyệt Android và iOS. Thay vào đó, ứng dụng sử dụng cặp API chuẩn của W3C/MDN là `navigator.mediaDevices.getUserMedia()` và `MediaRecorder`, kèm kiểm tra động định dạng hỗ trợ qua `MediaRecorder.isTypeSupported()` trước khi ghi [11], [21]. Để cải thiện tính tương thích và độ ổn định khi gửi tới mô hình nhận dạng tiếng nói, âm thanh ghi được từ micro còn được giải mã ngay trên trình duyệt, chuyển về kênh đơn (mono), lấy mẫu lại về tần số `16 kHz` dưới định dạng WAV PCM 16-bit, chuẩn hóa biên độ đỉnh có trần khuếch đại và đệm khoảng lặng ở hai đầu nhằm hạn chế mất âm tiết biên.

## 2.2. Nhận dạng giọng nói Whisper và trích xuất thông tin có cấu trúc bằng LLM

Hệ thống tách rời hai tầng suy luận độc lập trên nền tảng Cloudflare Workers AI Free. Theo tài liệu công bố tại thời điểm triển khai, gói miễn phí cung cấp hạn mức 10.000 Neurons mỗi ngày dùng chung cho cả hai tầng, không yêu cầu gắn thẻ thanh toán, đồng thời áp dụng chính sách Zero Data Retention (ZDR) cho các yêu cầu đồng bộ thông thường và không dùng nội dung khách hàng để huấn luyện mô hình [27], [28], [30]. Về vùng xử lý, Cloudflare không cung cấp bộ chọn vùng suy luận cố định và có danh sách sub-processors quốc tế gồm CoreWeave (Mỹ) và Nebius (Anh), do đó đề tài công bố minh bạch thông tin này trong biểu mẫu đồng thuận thay vì tuyên bố toàn bộ dữ liệu chỉ lưu tại Singapore [28].

Hai tầng suy luận bao gồm:

1. **Tầng nhận dạng tiếng nói (STT):** Sử dụng họ mô hình Whisper đa ngôn ngữ trên Cloudflare Workers AI, trong đó phiên bản `@cf/openai/whisper-large-v3-turbo` hỗ trợ tham số mã ngôn ngữ tiếng Việt (`language = "vi"`), bộ lọc phát hiện tiếng nói (`vad_filter = true`) để cắt bỏ nhiễu im lặng và ngữ cảnh khởi đầu (`initial_prompt`) định hướng từ vựng chi tiêu tiếng Việt [46], [47]. Chất lượng nhận dạng được đo chuẩn bằng tỷ lệ lỗi từ theo âm tiết (WER) và tỷ lệ lỗi ký tự (CER) sau chuẩn hóa chính tả mà không quy đổi biểu thức số tiền trước khi tính lỗi [5].
2. **Tầng trích xuất cấu trúc (LLM):** Sử dụng mô hình `@cf/meta/llama-3.3-70b-instruct-fp8-fast` ở nhiệt độ bằng `0` kèm chế độ JSON Mode (`response_format: json_schema`) dựa trên chuẩn đặc tả JSON Schema [6], [29], [30]. Thiết lập nhiệt độ bằng `0` nhằm giảm tính ngẫu nhiên giữa các lần suy luận trên cùng một câu nói đầu vào.

Đối với các nhà cung cấp AI khác từng được khảo sát, đề tài loại Gemini API khỏi phạm vi MVP vì gói miễn phí sử dụng nội dung gửi lên để cải thiện sản phẩm và có thể có người đọc kiểm tra, còn gói sử dụng hạn mức tín dụng trả phí bắt buộc gắn thẻ thanh toán Google Cloud Billing [19], [35], [36], [51]. Tương tự, các dịch vụ trả phí như OpenAI API và Google STT V2 cũng không được lựa chọn do trái ràng buộc cứng 0 VNĐ/tháng [20], [50].

## 2.3. Kiểm soát đầu ra tất định và cơ chế con người trong vòng lặp

Chế độ JSON Mode giúp ràng buộc cú pháp đầu ra theo lược đồ khai báo, nhưng tài liệu kỹ thuật của nhà cung cấp vẫn khẳng định nó không bảo đảm tuyệt đối việc tuân thủ đúng mọi ràng buộc ngữ nghĩa và nghiệp vụ [6], [29]. Do đó, mọi phản hồi từ LLM đều phải đi qua lớp xác thực lược đồ phía máy chủ bằng thư viện Zod và tiếp nối bằng bộ quy tắc xác định viết bằng TypeScript thuần. Bộ quy tắc này đảm nhận bốn nhiệm vụ mà LLM không đáng tin cậy nếu tự thực hiện:

- Chuẩn hóa số học tiếng Việt và kiểm soát từ lóng theo từ điển có phiên bản để ngăn lỗi cộng sai chữ số hoặc đoán tiền từ đơn vị vật lý.
- Quy đổi mốc thời gian tương đối và thứ trong tuần phía máy chủ theo múi giờ `Asia/Ho_Chi_Minh`, chặn ngày tương lai và gán trạng thái `unknown` cho các khoảng thời gian mơ hồ.
- Đối chiếu danh mục theo danh sách cho phép (whitelist) và áp dụng bảng ánh xạ xác định `merchant` ưu tiên trước `keyword` theo ranh giới từ tiếng Việt có dấu, gắn cờ xung đột khi có nhiều danh mục ứng viên.
- Phân nhánh minh bạch kết quả thành ba trường hợp: `extract` (đủ thông tin để tạo bản nháp), `clarify` (thiếu thông tin hoặc mơ hồ, cần hỏi lại người dùng) và `reject` (chứa nhiều giao dịch trong một câu hoặc không phải giao dịch).

Về mặt tương tác người và máy, hệ thống vận dụng nguyên lý giao diện phối hợp chủ động (mixed-initiative user interfaces) của Horvitz [7]. AI chỉ đóng vai trò đề xuất bản nháp khi đủ bằng chứng và chủ động đặt câu hỏi làm rõ khi không chắc chắn, trong khi người dùng luôn giữ quyền kiểm tra, chỉnh sửa và xác nhận cuối cùng trước khi lưu giao dịch. Đi kèm với xác nhận thủ công là cơ chế khóa chống trùng (idempotency key) theo cặp `(user_id, request_id)` nhằm bảo đảm các thao tác nhấn lặp hoặc gửi lại sau lỗi mạng không sinh giao dịch trùng lặp trong cơ sở dữ liệu.

## 2.4. An toàn dữ liệu, Row Level Security và giả danh hóa giọng nói

Nền tảng máy chủ ứng dụng sử dụng Next.js App Router (bản 16) với Node.js Runtime trên Vercel Functions kết hợp dịch vụ xác thực, cơ sở dữ liệu và lưu trữ tệp của Supabase [25]. Khi đồng bộ phiên đăng nhập giữa trình duyệt và máy chủ, ứng dụng sử dụng cơ chế `proxy.ts` của Next.js 16 cùng gói `@supabase/ssr` và xác thực mã JWT bằng phương thức `getClaims()` phía máy chủ [22]. Mọi tuyến API nhạy cảm đều tự kiểm tra phiên và quyền hạn theo nguyên tắc mặc định từ chối (fail-closed) thay vì phụ thuộc duy nhất vào lớp proxy hay ẩn giao diện.

Tại tầng dữ liệu, cơ chế Row Level Security (RLS) của PostgreSQL cho phép thực thi quy tắc cô lập dòng dữ liệu trực tiếp trong động cơ cơ sở dữ liệu [10]. Nhờ đó, mỗi truy vấn của người dùng chỉ đọc và ghi các bản ghi trùng khớp `user_id` lấy từ phiên JWT đã xác thực. Vai trò quản trị được tách sang bảng riêng `user_roles` và kiểm tra qua hàm máy chủ `is_admin()`, ngăn chặn leo quyền qua siêu dữ liệu người dùng tự khai. Các tệp âm thanh được lưu trong bucket riêng tư của Supabase Storage và chỉ truy cập bằng đường dẫn ký (signed URL) có thời hạn ngắn tối đa 5 phút [26].

Đối với bộ dữ liệu giọng nói phục vụ nghiên cứu, giọng nói tự nhiên mang đặc trưng sinh trắc có khả năng nhận diện người nói. Do đó, việc thay thế tên thật bằng mã số ngẫu nhiên chỉ được xem là giả danh hóa (pseudonymization), tuyệt đối không được tuyên bố là ẩn danh hóa hoàn toàn (anonymization). Quy trình thu thập dữ liệu tách biệt đồng thuận xử lý dịch vụ (mục A) với đồng thuận lưu trữ nghiên cứu (mục B), tách riêng schema `research` khỏi dữ liệu ứng dụng, đồng thời cung cấp mã rút lui để xóa dữ liệu theo tinh thần quy định tại Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 [12] và Nghị định số 356/2025/NĐ-CP [13].
