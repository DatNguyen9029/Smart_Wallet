# Chương 6. Kết luận và hướng phát triển

## 6.1. Tổng kết kết quả đạt được

Về mặt kỹ thuật phần mềm, đề tài đã hoàn thiện và triển khai thực tế ứng dụng Progressive Web App quản lý chi tiêu cá nhân Ví Thông Minh tại địa chỉ `https://smart-wallet-td.vercel.app` trong ràng buộc ngân sách vận hành 0 VNĐ/tháng không gắn thẻ thanh toán. Kiến trúc hệ thống tuân thủ đúng mô hình một cơ sở mã Next.js 16 App Router (chạy trên Vercel Hobby `Node.js 24.x`, vùng `sin1`), kết hợp cơ sở dữ liệu và lưu trữ riêng tư Supabase Free (vùng `ap-southeast-1`) cùng hai tầng suy luận tách biệt trên Cloudflare Workers AI Free (`@cf/openai/whisper-large-v3-turbo` và `@cf/meta/llama-3.3-70b-instruct-fp8-fast`).

Quy trình AI hai tầng đã hoàn tất trọn vẹn với lớp tiền xử lý âm thanh WAV PCM `16 kHz` mono trên trình duyệt (khử lệch DC và cắt khoảng lặng thừa an toàn), kiểm tra hai lớp magic bytes (`<= 2 MB`), xác thực lược đồ Zod (thử lại tối đa 1 lần), bộ quy tắc xác định cho số tiền/từ lóng/phương ngữ ba miền (`config/lexicon_v1.json`), chuẩn hóa ngày và thứ trong tuần theo múi giờ `Asia/Ho_Chi_Minh`, `250` quy tắc ánh xạ danh mục ưu tiên `merchant > keyword` có khử trùng từ ghép và gắn cờ xung đột, khôi phục lỗi âm vị/thanh điệu STT có kiểm chứng (`"Ý bạn là: ..."` chuyển `0 ms`), chuẩn hóa động từ khẩu ngữ trong ghi chú, định dạng hiển thị tiền tệ `VND` độc lập locale, xác nhận con người trong vòng lặp (`INV-01`) và khóa chống trùng idempotent theo `(user_id, request_id)` (`INV-04`).

Về mặt bảo mật, kiểm thử và sẵn sàng thực nghiệm, dự án đạt kết quả xác minh gồm: `27/27` tệp kiểm thử đơn vị (`130/130` ca pass), `0` lỗi lint và TypeScript, `19/19` kiểm tra RLS và riêng tư trực tiếp trên Supabase thật, `16/16` kiểm tra API E2E cục bộ cùng bộ kiểm thử trực tiếp trên Production `sin1` (gồm cả `parse-text`, `parse-voice` tệp `test1.m4a`, thứ trong tuần, CSV BOM chống chèn công thức và bền vững bảng khảo sát `0004`). Trên công cụ đánh giá đã đồng bộ 1-1 (`scripts/eval-extraction.mjs`), cấu hình `B3` đạt kết quả thử nghiệm sơ bộ thuyết phục trên các tập không khóa (`Dev-50`: `44/50` nhóm `(a)` + `6/50` nhóm `(b)`, `Amount/Date/Category Exact-match 44/44`, `p95 = 3.442 ms`; `Edge-50`: `37/50` nhóm `(a)` + `12/50` nhóm `(b)`, `Amount/Date Exact-match 38/38`, `Category Macro-F1 97,9%`; `OOS-20`: `20/20` từ chối đúng, `p95 = 2.874 ms`), trong khi tập kiểm thử `data/sentence_bank_test.csv` vẫn được khóa cứng (`INV-10`) cho tới mốc đóng băng Gate 5.

## 6.2. Hạn chế của đề tài

Để bảo đảm tính trung thực khoa học, đề tài ghi nhận rõ năm hạn chế:

1. **Chưa xác minh trên thiết bị iPhone thật (`D-03`):** Tác giả chưa có iPhone cá nhân nên hỗ trợ iOS Safari (tab trình duyệt và Add to Home Screen) mới ở mức thiết kế tương thích theo chuẩn web, chưa được đánh dấu đã xác minh cho tới khi hoàn tất biên bản kiểm thử mượn máy thật tại Gate 4.
2. **Quy mô mẫu mang tính mô tả:** Bộ dữ liệu mục tiêu `100` clip (`50` Dev / `50` Test tách người nói) và khảo sát người dùng `5` đến `10` tình nguyện viên phù hợp khung thời gian luận văn 12 tuần nhưng chỉ cho phép thống kê mô tả, chưa đủ để suy rộng cho mọi phương ngữ tiếng Việt.
3. **Độ trễ gọi nối tiếp trên hạ tầng miễn phí:** Hai lượt suy luận tuần tự STT và LLM trên gói miễn phí thường có độ trễ tổng khoảng `3` đến `7` giây mỗi giao dịch, chịu ảnh hưởng bởi đường truyền và tải của nhà cung cấp.
4. **Phạm vi giao dịch đơn:** Mỗi câu nói hiện chỉ xử lý một giao dịch duy nhất; các câu chứa nhiều giao dịch được từ chối an toàn kèm hướng dẫn tách câu.
5. **Phụ thuộc chính sách bên thứ ba:** Hạn mức `10.000 Neurons/ngày` của Cloudflare Workers AI cùng điều khoản Vercel Hobby và Supabase Free có thể thay đổi theo thời gian; khi hết quota, ứng dụng chuyển sang chế độ nhập câu chữ hoặc nhập tay thay vì tự phát sinh chi phí [45].

## 6.3. Hướng phát triển

Năm hướng mở rộng khả thi sau luận văn gồm: (1) hỗ trợ tách câu nhiều giao dịch để tạo danh sách bản nháp cho người dùng duyệt hàng loạt; (2) tích hợp trích xuất hóa đơn (OCR) bằng giải pháp cục bộ hoặc API miễn phí đáp ứng chuẩn bảo vệ dữ liệu; (3) mở rộng bộ dữ liệu giọng nói đa vùng miền kèm nhiều người gán nhãn độc lập để đo hệ số đồng thuận Cohen's Kappa; (4) hoàn thiện kiểm thử và tối ưu trải nghiệm thu âm dài hạn trên đa dạng thiết bị Android và iOS thực tế; và (5) nghiên cứu tích hợp suy luận nhẹ chạy cục bộ trên thiết bị nhằm giảm độ trễ mạng và tăng tính riêng tư dữ liệu.
