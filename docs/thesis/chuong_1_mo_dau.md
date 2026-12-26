# Chương 1. Mở đầu

## 1.1. Bối cảnh và đặt vấn đề

Quản lý chi tiêu cá nhân là thói quen tài chính thiết yếu đối với sinh viên và người đi làm trẻ, song việc duy trì ghi chép liên tục thường gặp rào cản từ thao tác nhập liệu. Trên các ứng dụng quản lý thu chi phổ biến tại Việt Nam như Sổ thu chi MISA [1] và MoneyLover [2], khi ghi nhận thủ công một giao dịch mới, người dùng phải lần lượt chọn loại thu hoặc chi, nhập số tiền, chọn danh mục, xác định ngày phát sinh và điền ghi chú. Quy trình lặp lại qua năm trường dữ liệu trên màn hình điện thoại nhỏ tạo ra ma sát thao tác, khiến nhiều khoản chi lẻ hằng ngày bị bỏ quên hoặc dồn đến cuối ngày mới ghi lại.

Nhập liệu bằng giọng nói là hướng giảm số thao tác tự nhiên trên thiết bị di động. Một câu nói ngắn như "sáng nay ăn phở bốn lăm ngàn" đã chứa đầy đủ thông tin để tạo một giao dịch hoàn chỉnh. Tuy nhiên, các nghiên cứu về nhận dạng giọng nói tiếng Việt cho thấy ngôn ngữ nói hằng ngày, đặc biệt trong hội thoại tài chính, vẫn tiềm ẩn nhiều thách thức đặc thù [3], [4]. Cụ thể, một hệ thống tự động xử lý câu chi tiêu tiếng Việt phải đồng thời giải quyết bốn dạng biểu đạt khó:

1. Số tiền đọc bằng chữ và cách nói tắt: ví dụ "bốn lăm ngàn", "một trăm mốt" (110.000 VND) hoặc "một triệu rưỡi" (1.500.000 VND).
2. Từ lóng đa nghĩa trùng với đơn vị đo lường vật lý: ví dụ "hai lít" hoặc "một chai rưỡi" trong ngữ cảnh tiền tệ khác hoàn toàn với "đổ hai lít xăng" hay "mua hai chai nước suối".
3. Động từ khẩu ngữ trong sinh hoạt: ví dụ "đá tô phở", "quất ly cà phê", "chén cơm tấm", cần được hiểu đúng loại chi tiêu và chuẩn hóa ghi chú lịch sự khi hiển thị.
4. Biểu thức thời gian tương đối và thứ trong tuần: ví dụ "hôm qua", "hôm kia", "hôm thứ năm này", "thứ năm tuần trước", hay các khoảng thời gian mơ hồ không nên đoán ngày cụ thể như "tuần rồi", "tháng trước", "đầu tháng".

Nếu một ứng dụng trí tuệ nhân tạo tự động suy đoán số tiền khi gặp câu mơ hồ hoặc tự lưu thẳng giao dịch mà không qua bước kiểm tra của người dùng, sai lệch số tiền và ngày tháng sẽ làm hỏng dữ liệu ngân sách và báo cáo tài chính. Vấn đề đặt ra là làm thế nào để giảm thao tác ghi chép bằng giọng nói tiếng Việt nhưng vẫn bảo đảm tính chính xác, tính minh bạch và quyền kiểm soát cuối cùng của người dùng.

## 1.2. Khoảng trống và hướng tiếp cận

Trên thị trường, cả Sổ thu chi MISA [1] lẫn MoneyLover [2] đều đã tích hợp nhập liệu bằng giọng nói, chụp hóa đơn và phân loại giao dịch tự động. Do đó, đóng góp của đề tài không nằm ở việc đưa chức năng nói vào ứng dụng chi tiêu, mà nằm ở việc thiết kế, hiện thực và đánh giá thực nghiệm một quy trình AI hai tầng có kiểm soát chặt chẽ cho câu chi tiêu tiếng Việt ngắn với ràng buộc chi phí vận hành 0 VNĐ/tháng.

Bảng 1.1 đối chiếu ba hướng tiếp cận chính: ứng dụng thương mại đóng kín, bộ quy tắc thuần dựa trên biểu thức chính quy (regex) và kiến trúc AI lai hai tầng có kiểm soát do đề tài đề xuất.

| Tiêu chí so sánh | Ứng dụng thương mại (MISA, MoneyLover) | Quy tắc / Regex thuần (Baseline B0) | Ví Thông Minh (Kiến trúc lai đề xuất B3) |
|---|---|---|---|
| Nền tảng triển khai | Ứng dụng native (Android, iOS) [1], [2] | Kịch bản hoặc mô-đun tích hợp | Cross-platform PWA một cơ sở mã cho Android và iOS |
| Hiểu số tiền nói bằng chữ và khẩu ngữ | Hộp đen, không công bố chi tiết thuật toán | Hạn chế lớn, không xử lý tốt số viết bằng chữ | Kết hợp LLM có lược đồ và bộ chuẩn hóa tất định theo từ điển có phiên bản |
| Kiểm soát lược đồ đầu ra | Không công bố | Cố định theo biểu thức | JSON Schema kết hợp xác thực Zod phía máy chủ [6] |
| Xử lý câu thiếu thông tin hoặc từ lóng mơ hồ | Tùy biến nội bộ | Dễ bỏ sót hoặc đoán sai | Phân nhánh tường minh ba trạng thái: `extract`, `clarify`, `reject` |
| Quyền kiểm soát trước khi lưu | Tùy cấu hình từng ứng dụng | Cần người dùng xem lại | Bắt buộc người dùng xác nhận theo nguyên lý mixed-initiative [7] |
| Chi phí vận hành AI mục tiêu | Mô hình kinh doanh thương mại | 0 VNĐ | 0 VNĐ/tháng (Cloudflare Workers AI Free, không gắn thẻ) |
| Đánh giá tách tầng và ablation | Không công bố bộ dữ liệu mở | Có thể đo cục bộ | Tách tầng STT, trích xuất (B0 đến B3), đầu-cuối 4 nhóm theo design science [8] |

Như thể hiện ở Bảng 1.1, cách tiếp cận quy tắc thuần không bao quát được sự đa dạng của tiếng Việt nói tự nhiên, còn cách dùng mô hình ngôn ngữ lớn (LLM) tự do không bảo đảm tuân thủ lược đồ dữ liệu và dễ mắc lỗi số học hoặc tự đoán ngày tương đối. Đề tài kết hợp ưu điểm hiểu ngữ nghĩa của LLM với tính xác định của tầng kiểm tra bằng mã nguồn thuần phía máy chủ, tuân theo phương pháp luận nghiên cứu khoa học thiết kế (design science research) nhằm tạo ra cả hiện vật phần mềm lẫn bộ bằng chứng đo lường có thể tái lập [8].

## 1.3. Mục tiêu đề tài và câu hỏi nghiên cứu

Mục tiêu chung của đề tài "Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt" (tên sản phẩm: Ví Thông Minh / Smart Wallet) là xây dựng một ứng dụng web tiến bộ đa nền tảng hướng tới trình duyệt Google Chrome trên Android và tương thích Safari trên iOS, kèm trang quản trị tối giản trên máy tính, vận hành trong giới hạn ngân sách 0 VNĐ/tháng.

Ba mục tiêu cụ thể gồm:

1. Thiết kế và triển khai hoàn chỉnh quy trình AI hai tầng có kiểm soát: ghi âm hoặc nhập câu chữ dự phòng, kiểm tra hai lớp phía client và server, nhận dạng tiếng nói (STT), trích xuất JSON theo lược đồ, kiểm tra bằng Zod và bộ quy tắc xác định tiếng Việt, hiển thị bản nháp cho người dùng xác nhận lưu chống trùng (idempotent) và ghi nhật ký `ai_logs` sạch dữ liệu nhạy cảm.
2. Xây dựng bộ dữ liệu giọng nói tiếng Việt miền chi tiêu cá nhân theo thiết kế tách người nói (speaker-disjoint) cùng giao thức đánh giá tách tầng STT, trích xuất (kèm thí nghiệm ablation B0 đến B3) và đầu-cuối bốn nhóm độc lập.
3. Đánh giá mô tả mức độ giảm thời gian hoàn thành và số thao tác chủ động khi nhập bằng giọng nói so với nhập tay trong khảo sát người dùng đối chứng cân bằng AB/BA.

Ba câu hỏi nghiên cứu (RQ) định hướng toàn bộ quá trình thiết kế và đánh giá:

- **RQ1 (tầng STT):** Mô hình nhận dạng giọng nói được lựa chọn đạt mức lỗi từ theo âm tiết tiếng Việt (WER), lỗi ký tự (CER) [5] và độ chính xác giá trị số tiền sau chuẩn hóa ở mức nào trên các nhóm câu rõ ràng, tự nhiên và khó?
- **RQ2 (tầng trích xuất và ablation):** Quy trình trích xuất có kiểm soát đề xuất (B3) cải thiện như thế nào so với quy tắc thuần (B0), LLM trả văn bản tự do (B1) và LLM chỉ có lược đồ (B2) về độ chính xác số tiền, ngày tháng, loại giao dịch, danh mục (Macro-F1) và hành vi hỏi làm rõ hoặc từ chối an toàn?
- **RQ3 (khảo sát người dùng mô tả):** Nhập giao dịch bằng giọng nói có giảm thời gian hoàn thành và số thao tác chủ động so với nhập tay trong thử nghiệm lặp lại AB/BA cân bằng trên nhóm 5 đến 10 tình nguyện viên hay không?

## 1.4. Phạm vi, ràng buộc và giới hạn

Phạm vi sản phẩm tập trung sâu vào luồng nhập giao dịch bằng AI (giọng nói 3 đến 7 giây và câu chữ dự phòng), đi kèm bốn nhóm chức năng quản lý thu chi ở mức đủ dùng: quản lý giao dịch (thêm, xem, sửa, xóa, lọc, tìm kiếm), danh mục whitelist cùng bảng ánh xạ `merchant/keyword` sang danh mục, ngân sách tháng có cảnh báo ngưỡng 80% và 100%, thống kê cơ bản kèm xuất CSV chuẩn UTF-8 BOM chống chèn công thức. Ngoài ra, hệ thống có trang quản trị tối giản trên PC (không mặc định xem giao dịch cá nhân của người dùng) và cổng thu thập dữ liệu nghiên cứu tuân thủ nguyên tắc đồng thuận tách biệt và giả danh hóa phù hợp bối cảnh Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 [12] và Nghị định số 356/2025/NĐ-CP [13].

Các hạng mục nằm ngoài phạm vi phiên bản MVP (chỉ ghi nhận ở hướng phát triển) gồm: nhận dạng hóa đơn (OCR), liên kết tài khoản hoặc đọc thông báo ngân hàng, xử lý nhiều giao dịch trong một câu nói (hệ thống chỉ từ chối an toàn và yêu cầu tách câu), dự báo chi tiêu, phát hiện giao dịch bất thường, huấn luyện lại hoặc tinh chỉnh mô hình AI, ghi âm nền khi đóng ứng dụng và đóng gói ứng dụng native trên kho APK/App Store.

Về ràng buộc vận hành, đề tài khóa cứng ngân sách 0 VNĐ/tháng (không gắn thẻ thanh toán, không bật billing hay dùng dịch vụ trả phí). Về thiết bị kiểm thử, nhóm tác giả sở hữu thiết bị Android thật để kiểm thử xuyên suốt nhưng chưa có iPhone cá nhân; do đó khả năng tương thích iOS Safari được thiết kế theo chuẩn web nhưng giữ trạng thái cần kiểm thử mượn máy thật trước khi công bố xác minh chính thức (xem mục 6.2).

## 1.5. Đóng góp chính và bố cục báo cáo

Đóng góp chính của luận văn bao gồm: (1) kiến trúc PWA chi phí 0 VNĐ tích hợp pipeline AI hai tầng có tách rời adapter, kiểm soát đầu ra xác định cho tiếng Việt và khóa chống trùng idempotent; (2) bộ công cụ chuẩn hóa số tiền, từ lóng có phiên bản, ngày và thứ trong tuần theo múi giờ Việt Nam, chuẩn hóa động từ khẩu ngữ trong ghi chú và cơ chế gắn cờ xung đột ánh xạ; (3) quy trình đánh giá thực nghiệm minh bạch tách tầng STT, trích xuất, ablation B0 đến B3 và giữ kín tập kiểm thử đúng một lần tại Gate 5.

Phần còn lại của báo cáo gồm năm chương. Chương 2 trình bày cơ sở lý thuyết và các công nghệ nền tảng. Chương 3 phân tích yêu cầu và thiết kế hệ thống kèm sơ đồ Use Case, hoạt động, tuần tự, trạng thái, lớp và cơ sở dữ liệu. Chương 4 mô tả quá trình triển khai, các cải tiến kỹ thuật thực tế và ma trận kiểm thử bốn tầng. Chương 5 trình bày thiết kế thực nghiệm, kết quả sơ bộ đã đồng bộ trên tập phát triển và khung báo cáo chính thức tại Gate 5. Chương 6 tổng kết kết quả, hạn chế và hướng phát triển.
