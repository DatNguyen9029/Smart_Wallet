# Chương 1. Mở đầu

## 1.1. Bối cảnh và đặt vấn đề

Quản lý chi tiêu cá nhân là nhu cầu thường xuyên của sinh viên và người đi làm, song việc duy trì thói quen ghi chép vẫn gặp rào cản về thao tác nhập liệu. Trên các ứng dụng phổ biến như MISA Money Keeper hoặc Money Lover [VERIFY: kiểm tra phiên bản, tính năng giọng nói và tài liệu công bố hiện hành trước khi nộp], người dùng khi ghi nhận một giao dịch thủ công thường phải lần lượt chọn loại thu hoặc chi, nhập số tiền, chọn danh mục, chọn ngày và điền ghi chú. Quy trình nhiều bước này làm giảm tần suất ghi chép ngay tại thời điểm phát sinh giao dịch.

Nhập liệu bằng giọng nói là hướng giảm số thao tác tự nhiên trên điện thoại di động. Tuy nhiên, tiếng Việt nói hằng ngày chứa nhiều cách biểu đạt khó cho hệ thống tự động: số tiền đọc bằng chữ và viết tắt (ví dụ "bốn lăm ngàn", "một triệu rưỡi"), từ lóng theo ngữ cảnh ("hai xị", "ba củ rưỡi", "một chai tám") có nguy cơ trùng với đơn vị đo lường vật lý ("đổ hai lít xăng", "mua hai chai nước suối"), động từ khẩu ngữ ("đá tô phở", "quất ly cà phê") và cụm thời gian tương đối ("hôm qua", "tuần rồi"). Nếu một hệ thống AI tự suy đoán hoặc tự lưu giao dịch khi câu nói thiếu thông tin hay mơ hồ, sai lệch số tiền và ngày tháng sẽ làm hỏng dữ liệu tài chính của người dùng.

## 1.2. Khoảng trống và hướng tiếp cận

Các cách tiếp cận chỉ dựa vào biểu thức chính quy (regex) và từ khóa cố định không giải quyết tốt số tiền nói bằng chữ và ngữ cảnh khẩu ngữ tiếng Việt. Ngược lại, các mô hình ngôn ngữ lớn (LLM) có thể hiểu ngữ nghĩa linh hoạt nhưng không tự bảo đảm tuân thủ lược đồ dữ liệu, không tự chống ngày tương lai, và không nên tự tính ngày tuyệt đối từ mốc tương đối. Do đó, bài toán đặt ra không chỉ là gọi một API nhận dạng giọng nói và trích xuất, mà là xây dựng một quy trình AI có kiểm soát: tách tầng nhận dạng giọng nói (STT) khỏi tầng trích xuất (LLM), kiểm tra đầu ra bằng lược đồ xác định cùng bộ quy tắc nghiệp vụ phía máy chủ, phân biệt rõ ba trạng thái extract, clarify và reject, và bắt buộc người dùng xem lại trước khi lưu.

## 1.3. Mục tiêu đề tài và câu hỏi nghiên cứu

Đề tài "Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt" (tên sản phẩm: Ví Thông Minh / Smart Wallet) hướng tới xây dựng một ứng dụng web tiến bộ đa nền tảng chạy trên trình duyệt Android và thiết kế tương thích cho Safari trên iOS, kèm trang quản trị tối giản trên máy tính, với ràng buộc ngân sách vận hành 0 VNĐ/tháng.

Ba câu hỏi nghiên cứu được đặt ra xuyên suốt luận văn:

1. RQ1 (tầng STT): Mô hình nhận dạng giọng nói được lựa chọn đạt mức lỗi từ theo âm tiết tiếng Việt (WER), lỗi ký tự (CER) và độ chính xác trường số tiền ở mức nào trên các nhóm câu rõ ràng, tự nhiên và khó?
2. RQ2 (tầng trích xuất và ablation): Quy trình trích xuất có kiểm soát đề xuất (B3) cải thiện bao nhiêu so với quy tắc thuần (B0), LLM văn bản tự do (B1) và LLM chỉ có lược đồ (B2) về độ chính xác số tiền, ngày tháng, loại giao dịch, danh mục (Macro-F1) và hành vi hỏi làm rõ hoặc từ chối an toàn?
3. RQ3 (khảo sát người dùng mô tả): Nhập giao dịch bằng giọng nói có giảm thời gian hoàn thành và số thao tác chủ động so với nhập tay trong thử nghiệm lặp lại AB/BA cân bằng với 5 đến 10 tình nguyện viên hay không?

## 1.4. Phạm vi và giới hạn

Phạm vi sản phẩm tập trung sâu vào quy trình AI nhập giao dịch bằng giọng nói và câu chữ dự phòng, đi kèm các chức năng quản lý thu chi ở mức đủ dùng: quản lý giao dịch (thêm, xem, sửa, xóa, lọc, tìm kiếm), danh mục và bảng ánh xạ merchant/keyword sang danh mục, ngân sách tháng có cảnh báo 80% và 100%, thống kê cơ bản kèm xuất CSV chuẩn UTF-8 BOM chống chèn công thức, và trang quản trị tối giản không mặc định xem giao dịch cá nhân của người dùng.

Đề tài không triển khai quét hóa đơn (OCR), liên kết ngân hàng, đọc thông báo ngân hàng, nhiều giao dịch trong một câu nói, dự báo chi tiêu, phát hiện giao dịch bất thường, huấn luyện lại mô hình AI, ghi âm nền hoặc ứng dụng di động native (APK/App Store). Về thiết bị kiểm thử, nhóm tác giả có thiết bị Android thật nhưng chưa có iPhone cá nhân; khả năng tương thích iOS được thiết kế theo chuẩn web nhưng giữ trạng thái chưa xác minh trên thiết bị thật cho tới khi có biên bản kiểm thử mượn máy (xem mục 6.2).

## 1.5. Bố cục báo cáo

Phần còn lại của luận văn gồm năm chương. Chương 2 trình bày cơ sở lý thuyết và các công nghệ nền tảng. Chương 3 mô tả phân tích và thiết kế kiến trúc hệ thống, quy trình AI và cơ sở dữ liệu. Chương 4 trình bày quá trình triển khai cùng kết quả kiểm thử phần mềm và bảo mật. Chương 5 trình bày thiết kế bộ dữ liệu, giao thức đánh giá và kết quả thực nghiệm (cập nhật chính thức sau Gate 5). Chương 6 tổng kết kết quả, hạn chế và hướng phát triển.
