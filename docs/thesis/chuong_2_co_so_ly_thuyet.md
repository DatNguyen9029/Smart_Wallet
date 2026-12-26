# Chương 2. Cơ sở lý thuyết và công nghệ

## 2.1. Ứng dụng web tiến bộ (PWA) và ghi âm đa nền tảng

Progressive Web App (PWA) cho phép phân phối một cơ sở mã web duy nhất có thể cài đặt lên màn hình chính điện thoại thông qua Web App Manifest và hoạt động ổn định hơn nhờ Service Worker [VERIFY: trích dẫn tài liệu MDN Web Docs về PWA và Service Worker]. Trong phạm vi bảo vệ dữ liệu tài chính cá nhân, Service Worker của đề tài chỉ lưu đệm bộ khung tĩnh của ứng dụng (app shell), không lưu đệm phản hồi API, trang quản trị, âm thanh, bản gỡ băng hay đường dẫn ký tạm thời.

Đối với chức năng ghi âm, đề tài không sử dụng Web Speech API làm tầng nhận dạng chính do mức độ hỗ trợ khác biệt giữa các trình duyệt di động. Thay vào đó, trình duyệt sử dụng cặp API chuẩn navigator.mediaDevices.getUserMedia() và MediaRecorder kèm kiểm tra động MediaRecorder.isTypeSupported() [VERIFY: trích dẫn MDN Web Docs cho MediaRecorder và isTypeSupported]. Khi xử lý trên trình duyệt trước khi gửi lên máy chủ, âm thanh được chuyển về định dạng WAV PCM 16-bit đơn kênh ở tần số lấy mẫu 16 kHz kèm chuẩn hóa biên độ và đệm im lặng ở hai đầu để hạn chế mất âm tiết biên.

## 2.2. Nhận dạng giọng nói Whisper và trích xuất cấu trúc bằng LLM

Hệ thống tách rời hai tầng suy luận độc lập trên nền tảng Cloudflare Workers AI Free (hạn mức 10.000 Neurons mỗi ngày, không yêu cầu gắn thẻ thanh toán và áp dụng chính sách Zero Data Retention cho yêu cầu đồng bộ theo tài liệu công bố tại thời điểm triển khai [VERIFY: trích dẫn URL chính thức Cloudflare Workers AI pricing và data usage kèm ngày truy cập]):

1. Tầng STT sử dụng họ mô hình Whisper (chốt phiên bản @cf/openai/whisper-large-v3-turbo sau thử nghiệm sơ bộ), hỗ trợ tham số ngôn ngữ tiếng Việt (language = "vi"), bộ lọc phát hiện tiếng nói (vad_filter = true) và ngữ cảnh khởi đầu (initial_prompt) chứa từ vựng chi tiêu tiếng Việt.
2. Tầng trích xuất sử dụng mô hình ngôn ngữ @cf/meta/llama-3.3-70b-instruct-fp8-fast kèm chế độ JSON Mode (response_format: json_schema) và nhiệt độ bằng 0 nhằm tăng tính ổn định của đầu ra có cấu trúc.

## 2.3. Kiểm soát đầu ra AI và cơ chế con người trong vòng lặp

Chế độ JSON Mode của mô hình không bảo đảm tuyệt đối tính hợp lệ ngữ nghĩa và quy tắc nghiệp vụ. Do đó, mọi phản hồi JSON từ LLM đều phải đi qua kiểm tra lược đồ bằng Zod ở phía máy chủ [VERIFY: tài liệu chính thức Zod v4] và tầng quy tắc xác định viết bằng TypeScript thuần. Thiết kế kết hợp ba nhánh kết quả rõ ràng gồm extract (tạo bản nháp), clarify (hỏi làm rõ khi thiếu thông tin hoặc mơ hồ) và reject (từ chối câu chứa nhiều giao dịch hoặc ngoài phạm vi).

Theo nguyên tắc tương tác chủ động phối hợp (human-in-the-loop) [VERIFY: trích dẫn học thuật về mixed-initiative user interfaces nếu sử dụng], mô hình AI không bao giờ tự ghi trực tiếp giao dịch vào cơ sở dữ liệu. Người dùng luôn được kiểm tra, chỉnh sửa và chủ động xác nhận lưu thông qua khóa chống trùng (idempotency key).

## 2.4. An toàn dữ liệu, Row Level Security và giả danh hóa giọng nói

Hệ thống sử dụng Next.js App Router kết hợp Supabase PostgreSQL và Supabase Auth [VERIFY: tài liệu Next.js 16 proxy.ts và Supabase SSR getClaims()]. Cô lập dữ liệu giữa các người dùng được thực thi ngay tại tầng cơ sở dữ liệu thông qua Row Level Security (RLS), đảm bảo mọi truy vấn chỉ đọc và ghi dòng thuộc user_id rút ra từ JWT đã xác thực phía máy chủ.

Giọng nói tự nhiên có khả năng nhận diện cá nhân, vì vậy dữ liệu thu thập phục vụ nghiên cứu không được tuyên bố là đã ẩn danh hoàn toàn. Đề tài áp dụng thuật ngữ giả danh hóa (pseudonymization), tách riêng schema research và bucket lưu trữ riêng tư research-audio khỏi dữ liệu nghiệp vụ, đồng thời cấp mã rút lui riêng để hỗ trợ xóa dữ liệu trong tối đa 7 ngày làm việc [VERIFY: đối chiếu trích dẫn chính thức Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP].
