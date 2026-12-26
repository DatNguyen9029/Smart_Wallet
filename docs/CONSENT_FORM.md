# BIỂU MẪU THÔNG TIN VÀ ĐỒNG THUẬN ĐIỆN TỬ (THU THẬP DỮ LIỆU GIỌNG NÓI NGHIÊN CỨU)

> **Trạng thái tài liệu:** `NEEDS SUPERVISOR CONFIRMATION` (`S-03`, `S-04` trong `DECISION_REGISTER.md`)  
> **Quy tắc bắt buộc:** Không mở liên kết thu thập chính thức cho tình nguyện viên trước khi Giảng viên hướng dẫn (GVHD) và/hoặc đơn vị phụ trách xác nhận nội dung biểu mẫu này, hoàn tất cấu hình opt-out huấn luyện AI trên Vercel Hobby và chốt Model ID tại Gate 1.

---

## Thông tin chung về nghiên cứu

- **Tên đề tài luận văn tốt nghiệp:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt
- **Sinh viên thực hiện:** Nguyễn Thành Đạt — MSSV: B2303806 — Lớp: K49 Kỹ thuật phần mềm
- **Đơn vị:** Trường Công nghệ thông tin và Truyền thông, Đại học Cần Thơ
- **Giảng viên hướng dẫn:** ThS. Võ Huỳnh Trâm
- **Địa chỉ trang thu thập trực tuyến:** `[ĐIỀN URL TRIỂN KHAI *.vercel.app SAU GATE 1]`
- **Kênh liên hệ phụ trách dữ liệu:** `[ĐIỀN EMAIL / KÊNH LIÊN HỆ CHÍNH THỨC]`
- **Thời gian thu thập dự kiến:** `[ĐIỀN NGÀY BẮT ĐẦU – NGÀY KẾT THÚC]`
- **Mốc xóa toàn bộ dữ liệu thô dự kiến:** Trong vòng 30 ngày sau buổi bảo vệ luận văn (`[ĐIỀN NGÀY CỤ THỂ SAU KHI CÓ LỊCH BẢO VỆ]`)

---

## Mục đích và yêu cầu tham gia

Nghiên cứu nhằm đánh giá độ chính xác của quy trình nhận dạng giọng nói và trích xuất giao dịch tiếng Việt bằng AI trên ứng dụng web tiến bộ (PWA) *Ví Thông Minh (Smart Wallet)*.

- **Điều kiện tham gia:** Người tham gia tự nguyện từ **đủ 18 tuổi trở lên**, nói tiếng Việt, sử dụng điện thoại di động có trình duyệt hỗ trợ ghi âm (khuyến nghị Google Chrome trên Android hoặc Safari trên iOS).
- **Thời lượng thực hiện:** Khoảng **7–10 phút**, đọc và ghi âm **10 câu mô phỏng chi tiêu ngắn** (mỗi câu dài 3–7 giây) do hệ thống cung cấp sẵn.
- **Tính tự nguyện:** Bạn có quyền từ chối tham gia hoặc dừng lại bất kỳ lúc nào trước khi bấm gửi mà không chịu bất kỳ ảnh hưởng nào.

---

## Mười nội dung công bố bắt buộc về xử lý và bảo vệ dữ liệu

Trước khi bật micro, vui lòng đọc kỹ 10 nội dung dưới đây:

1. **Loại dữ liệu được thu thập:**
   - Bản ghi âm giọng nói ngắn (3–7 giây/clip, dung lượng ≤ 2 MB/clip) cho 10 câu mô phỏng do hệ thống hiển thị.
   - Văn bản chuyển giọng nói thành chữ (transcript) và nhãn phân tích giao dịch tương ứng.
   - Thông tin kỹ thuật tối thiểu phục vụ đánh giá đa nền tảng: loại trình duyệt/hệ điều hành, định dạng MIME, thời lượng và dung lượng file.
   - Vùng giọng nói tự khai (Bắc / Trung / Nam — **tùy chọn**, không bắt buộc) và xác nhận đủ 18 tuổi.
   - **Không thu thập** họ tên, địa chỉ email, số điện thoại, số tài khoản hay bất kỳ dữ liệu tài chính thật nào của bạn. Phiên thu thập sử dụng đăng nhập ẩn danh (không cần tạo tài khoản).

2. **Xử lý trung gian tại Vercel Functions:**
   - File âm thanh được gửi qua kết nối mã hóa HTTPS tới máy chủ trung gian Next.js Route Handlers chạy trên **Vercel Functions** (gói Hobby; cấu hình vùng ưu tiên Singapore `sin1` nếu tài khoản hỗ trợ; kiểm tra thực tế tại Gate 1).
   - Vercel có thể ghi nhận log kỹ thuật vận hành (không lưu nội dung âm thanh/transcript trong log ứng dụng của nhóm). Tùy chọn sử dụng dữ liệu để huấn luyện mô hình của Vercel được tắt (opt-out) theo chính sách hiện hành trước khi mở thu thập (`S-04`).

3. **Xử lý nhận dạng giọng nói (STT) tại Cloudflare Workers AI:**
   - File âm thanh và mã ngôn ngữ tiếng Việt (`vi`) được chuyển tiếp từ máy chủ tới **Cloudflare Workers AI Free** sử dụng mô hình Whisper (`@cf/openai/whisper-large-v3-turbo` — đã khóa tại Gate 1 ngày 26/12/2026) để chuyển thành văn bản.
   - Theo tài liệu công bố của Cloudflare tại thời điểm kiểm chứng, Cloudflare Workers AI áp dụng chính sách **Zero Data Retention (ZDR)** cho request suy luận đồng bộ thông thường và không sử dụng nội dung gửi lên để huấn luyện mô hình.
   - **Lưu ý chuyển dữ liệu xuyên biên giới:** Cloudflare Workers AI không cung cấp bộ chọn vùng suy luận cố định và có thể sử dụng các nhà cung cấp hạ tầng phụ trợ (sub-processors) ngoài Việt Nam (bao gồm CoreWeave tại Hoa Kỳ và Nebius tại Vương quốc Anh theo danh sách công bố).

4. **Xử lý trích xuất thông tin (LLM) tại Cloudflare Workers AI:**
   - Chỉ văn bản transcript và danh sách tên danh mục chi tiêu được gửi tới mô hình ngôn ngữ trên **Cloudflare Workers AI Free** (`@cf/meta/llama-3.3-70b-instruct-fp8-fast` — đã khóa tại Gate 1 ngày 26/12/2026) để tạo bản nháp giao dịch JSON. **File âm thanh không được gửi tới tầng LLM.**
   - Áp dụng cùng điều khoản ZDR và lưu ý vùng xử lý/sub-processors nêu tại Mục 3.

5. **Lưu trữ dữ liệu tại Supabase:**
   - Cơ sở dữ liệu và kho tệp riêng tư được lưu trên **Supabase Free** khởi tạo tại vùng **`ap-southeast-1` (Singapore)**.
   - Toàn bộ dữ liệu nghiên cứu được lưu trong schema (`research`) và kho lưu trữ riêng tư (`research-audio`) tách biệt hoàn toàn với dữ liệu người dùng ứng dụng thông thường, chỉ truy cập qua đường dẫn ký tạm thời có hiệu lực tối đa **5 phút** và chỉ nhóm nghiên cứu cùng GVHD có quyền truy cập.

6. **Xử lý âm thanh trong bộ nhớ và cơ chế xóa ngay khi không đồng ý lưu nghiên cứu:**
   - Âm thanh được xử lý trong bộ nhớ của hàm Vercel để chuyển sang dịch vụ STT.
   - Nếu bạn **chỉ đồng ý Mục A** (xử lý dịch vụ) và **không tích Mục B** (lưu dữ liệu nghiên cứu), file âm thanh tạm (nếu có) sẽ bị xóa ngay sau khi nhận transcript và clip của bạn **không** được đưa vào bộ dữ liệu nghiên cứu.

7. **Giả danh hóa (Pseudonymization) — không tuyên bố ẩn danh tuyệt đối:**
   - Mỗi người tham gia được hệ thống cấp một **Mã người tham gia ngẫu nhiên** (ví dụ `P-XXXX`) và một **Mã rút lui riêng** (ví dụ `W-XXXX-XXXX`) hiển thị một lần sau khi hoàn tất gửi bài.
   - Bảng ánh xạ giữa Mã rút lui và Mã người tham gia được lưu tách biệt dưới dạng băm/mã hóa, chỉ người phụ trách dữ liệu được truy cập.
   - Do giọng nói tự nhiên về bản chất vẫn có khả năng nhận diện cá nhân, nghiên cứu sử dụng đúng thuật ngữ **giả danh hóa (pseudonymization)** và không tuyên bố bản ghi âm đã được ẩn danh hoàn toàn.

8. **Nhật ký kỹ thuật (`ai_logs`) không chứa dữ liệu cá nhân:**
   - Nhật ký vận hành `ai_logs` chỉ ghi mã yêu cầu (`request_id`), tên mô hình, phiên bản prompt/schema, thời gian xử lý, mã trạng thái/lỗi và nhóm kết quả.
   - Nhật ký **tuyệt đối không** lưu file âm thanh, văn bản transcript, địa chỉ email, mã rút lui hay đường dẫn ký tạm thời.

9. **Thời hạn lưu trữ và tiêu hủy dữ liệu:**
   - **Âm thanh xử lý nghiệp vụ thông thường** (khi không thuộc bộ dữ liệu nghiên cứu): xóa ngay sau khi có transcript, tối đa 7 ngày nếu phát sinh lỗi kỹ thuật cần khắc phục.
   - **Dữ liệu nghiên cứu** (âm thanh, transcript, nhãn vàng của người đồng ý Mục B): xóa sạch trên Supabase Storage, PostgreSQL và mọi bản sao của nhóm nghiên cứu trong vòng **30 ngày sau buổi bảo vệ luận văn**.
   - **Bảng ánh xạ Mã rút lui:** lưu mã hóa đến khi hoàn tất xóa toàn bộ dữ liệu thô (cùng thời hạn 30 ngày sau buổi bảo vệ), sau đó tiêu hủy hoàn toàn.
   - **Kết quả tổng hợp:** các bảng số đếm, tỷ lệ phần trăm, biểu đồ, chỉ số WER/CER/F1 không chứa thông tin định danh sẽ được lưu giữ trong báo cáo luận văn và không thể tách xóa riêng lẻ từng người sau khi đã tổng hợp.

10. **Quyền rút dữ liệu bằng Mã rút lui:**
    - Bạn có quyền yêu cầu xóa toàn bộ âm thanh, transcript và nhãn liên kết với Mã rút lui của mình **bất kỳ lúc nào** trước thời hạn tiêu hủy dữ liệu (kể cả sau mốc khóa số liệu đánh giá cuối tuần 9; nếu yêu cầu gửi sau khi số liệu tổng hợp đã hình thành, nhóm vẫn xóa toàn bộ dữ liệu gốc theo mã rút lui và ghi chú điều chỉnh/hạn chế trung thực vào báo cáo).
    - **Cách thực hiện:** nhập Mã rút lui tại biểu mẫu rút dữ liệu trực tuyến `[ĐIỀN URL /research/withdraw]` hoặc gửi Mã rút lui qua kênh liên hệ chính thức (không cần cung cấp họ tên hay email).
    - **Thời gian xử lý:** hoàn tất xóa dữ liệu trên hệ thống của nhóm nghiên cứu (Supabase Storage, PostgreSQL và bản sao cục bộ) trong vòng tối đa **7 ngày làm việc**, gửi yêu cầu xóa liên quan tới nhà cung cấp bên thứ ba theo điều khoản công bố của họ (không cam kết vượt quá điều khoản của nhà cung cấp và ghi nhận lại phản hồi), đồng thời cho phép bạn tra cứu trạng thái xử lý bằng chính Mã rút lui.

> **Lưu ý về thay đổi nhà cung cấp và cơ sở pháp lý:** Nếu nghiên cứu có bất kỳ thay đổi nào về nhà cung cấp AI hoặc sub-processors, biểu mẫu đồng thuận sẽ được cập nhật trước khi thu thập tiếp và dữ liệu cũ không được chuyển sang bên mới khi chưa có đồng thuận phù hợp. Quy trình chuyển dữ liệu xuyên biên giới và rút/xóa dữ liệu được xây dựng đối chiếu theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP và phải được GVHD/đơn vị phụ trách xác nhận trước khi mở thu thập; nghiên cứu không tự tuyên bố tuân thủ pháp lý tuyệt đối.

---

## Phần xác nhận đồng thuận điện tử (hiển thị trên giao diện `/research`)

Vui lòng tích chọn các ô tương ứng trước khi bắt đầu:

- `[ ]` **Xác nhận độ tuổi và tự nguyện (Bắt buộc):** Tôi xác nhận mình từ **đủ 18 tuổi trở lên**, đã đọc hiểu 10 nội dung trên và tự nguyện tham gia mà không cung cấp thông tin tài chính thật.
- `[ ]` **Đồng thuận A — Xử lý dịch vụ AI (Bắt buộc để ghi âm và thử nghiệm):** Tôi đồng ý để bản ghi âm giọng nói mô phỏng của tôi đi qua Vercel Functions tới nhà cung cấp STT (Cloudflare Workers AI) và văn bản transcript được gửi tới nhà cung cấp LLM (Cloudflare Workers AI) nhằm chuyển đổi và trích xuất thử nghiệm, đồng thời biết rằng dữ liệu có thể được xử lý ngoài lãnh thổ Việt Nam theo Mục 3–4.
- `[ ]` **Đồng thuận B — Lưu trữ phục vụ bộ dữ liệu nghiên cứu (Tự nguyện, không bắt buộc):** Tôi đồng ý để nhóm nghiên cứu lưu giữ bản ghi âm, transcript và nhãn phân loại của tôi dưới dạng giả danh hóa trong kho riêng tư Supabase (`ap-southeast-1`) phục vụ đánh giá luận văn cho đến tối đa **30 ngày sau buổi bảo vệ**, và tôi biết mình có quyền yêu cầu xóa dữ liệu bất kỳ lúc nào bằng Mã rút lui.

---

## Thông báo cấp mã sau khi gửi thành công (Mẫu hiển thị trên màn hình)

> **Cảm ơn bạn đã hoàn thành 10 câu ghi âm!**  
> - **Mã người tham gia (giả danh):** `P-XXXX`  
> - **Mã rút lui của bạn:** `W-XXXX-XXXX`  
> Vui lòng lưu lại (hoặc chụp màn hình) **Mã rút lui** nếu bạn muốn yêu cầu xóa dữ liệu sau này tại `[ĐIỀN URL /research/withdraw]`. Hệ thống không lưu họ tên hay email nên chỉ có thể đối chiếu xóa dữ liệu bằng mã này.
