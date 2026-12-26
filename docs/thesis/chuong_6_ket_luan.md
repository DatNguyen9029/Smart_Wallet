# Chương 6. Kết luận và hướng phát triển

## 6.1. Tổng kết kết quả đạt được

Về mặt kỹ thuật phần mềm, đề tài đã hoàn thiện ứng dụng Progressive Web App quản lý chi tiêu cá nhân Ví Thông Minh đáp ứng trọn vẹn ràng buộc ngân sách vận hành 0 VNĐ/tháng không gắn thẻ thanh toán. Quy trình AI hai tầng tách biệt đã được triển khai đầu-cuối trên Cloudflare Workers AI Free (Whisper Large v3 Turbo và Llama 3.3 70B Instruct JSON Mode), đi kèm tầng kiểm tra lược đồ Zod, bộ quy tắc xác định cho số tiền/từ lóng/ngày giờ Việt Nam, cơ chế ánh xạ danh mục có gắn cờ xung đột, chuẩn hóa ghi chú từ động từ khẩu ngữ, xác nhận người dùng trước khi lưu và khóa chống trùng idempotent theo (user_id, request_id).

Về mặt bảo mật và sẵn sàng nghiên cứu, hệ thống đã vượt qua 19/19 kiểm tra RLS, riêng tư dữ liệu và kho tệp trực tiếp trên Supabase thật cùng 16/16 kiểm tra tích hợp HTTP API trên bản build production. Cổng thu thập dữ liệu nghiên cứu (/research), cổng rút dữ liệu theo mã rút lui (/research/withdraw), công cụ khảo sát AB/BA (/app/study) và bộ script đánh giá tách tầng (STT WER/CER, Extraction Macro-F1, Ablation B0 đến B3) đều đã sẵn sàng và khóa chặt tập kiểm thử cho tới mốc đóng băng Gate 5.

## 6.2. Hạn chế của đề tài

Để bảo đảm tính trung thực khoa học, đề tài ghi nhận rõ các hạn chế sau:

1. Xác minh trên thiết bị iOS: Nhóm tác giả hiện chưa có iPhone cá nhân. Do đó, mọi tuyên bố hỗ trợ iOS Safari và chế độ Add to Home Screen vẫn ở trạng thái thiết kế tương thích chưa xác minh trên thiết bị thật cho tới khi có biên bản kiểm thử mượn máy (hoặc phải nêu rõ là hạn chế nếu chưa mượn được trước Gate 4).
2. Quy mô dữ liệu đánh giá: Bộ dữ liệu mục tiêu 100 clip (50 dev / 50 test speaker-disjoint) và khảo sát người dùng 5 đến 10 tình nguyện viên phù hợp phạm vi luận văn tốt nghiệp 12 tuần nhưng chỉ cho phép thống kê mô tả, không suy rộng cho toàn bộ dân số hay mọi phương ngữ tiếng Việt.
3. Độ trễ suy luận đám mây miễn phí: Với hai lượt gọi nối tiếp STT và LLM trên gói Cloudflare Workers AI Free, tổng độ trễ trung bình dao động khoảng 3 đến 5 giây mỗi giao dịch, phụ thuộc chất lượng mạng và hạ tầng suy luận.
4. Giới hạn giao dịch đơn: Mỗi câu nói chỉ xử lý một giao dịch; các câu chứa nhiều giao dịch được từ chối an toàn kèm hướng dẫn tách câu thay vì tự tách.
5. Phụ thuộc gói miễn phí bên thứ ba: Hạn mức 10.000 Neurons/ngày của Cloudflare Workers AI và điều khoản gói Vercel Hobby/Supabase Free có thể thay đổi theo thời gian; khi chạm hạn mức, hệ thống dừng AI và chuyển sang nhập câu chữ/nhập tay chứ không tự phát sinh chi phí.

## 6.3. Hướng phát triển

Các tính năng nằm ngoài phạm vi MVP được đề xuất làm hướng mở rộng tiếp theo gồm: (1) hỗ trợ tách và xác nhận nhiều giao dịch trong một câu nói kèm giao diện duyệt hàng loạt; (2) tích hợp nhận dạng hóa đơn (OCR) cục bộ hoặc API miễn phí phù hợp điều khoản dữ liệu; (3) mở rộng tập dữ liệu giọng nói đa vùng miền có nhiều người gán nhãn độc lập để đo hệ số đồng thuận Cohen's Kappa; (4) đánh giá thêm khả năng hoạt động offline hoàn chỉnh hơn cho dữ liệu cá nhân bằng cơ chế đồng bộ an toàn có giải quyết xung đột; và (5) hoàn tất kiểm thử dài hạn trên đa dạng dòng máy Android và iOS thực tế.
