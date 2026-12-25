# GIAO THỨC KHẢO SÁT NGƯỜI DÙNG MÔ TẢ (USER STUDY PROTOCOL — RQ3)

> **Đề tài:** Xây dựng ứng dụng PWA quản lý chi tiêu cá nhân tích hợp AI nhận dạng giọng nói và trích xuất thông tin giao dịch tiếng Việt  
> **Câu hỏi nghiên cứu phục vụ (RQ3):** Nhập giao dịch bằng giọng nói có giảm thời gian và số thao tác so với nhập tay trong thử nghiệm người dùng mô tả hay không, khi cả hai cách dùng cùng bộ 5 giao dịch, thứ tự AB/BA cân bằng, và được đo tự động trong ứng dụng?  
> **Phiên bản:** 1.0 (chạy tại Tuần 8–9 sau khi đóng băng hệ thống ở Gate 4)

---

## 1. Thiết kế tổng thể và phạm vi suy luận

- **Loại thiết kế:** Thử nghiệm lặp lại trong cùng đối tượng (within-subject) có **cân bằng thứ tự AB/BA** để giảm hiệu ứng học (learning effect) và hiệu ứng quen giao diện.
- **Cỡ mẫu mục tiêu:** **5–10 tình nguyện viên** (từ 18 tuổi trở lên, sinh viên/người đi làm sử dụng điện thoại thông minh hằng ngày).
- **Hình thức tổ chức:** Trực tuyến qua một liên kết duy nhất (hoặc trực tiếp nếu thuận tiện, nhưng dùng cùng giao diện ghi log tự động của ứng dụng).
- **Tách bạch nhóm tham gia:** Nhóm người dùng thử nghiệm RQ3 được quản lý tách biệt với nhóm 10 người thu 100 clip giọng nói (RQ1/RQ2). Nếu có tình nguyện viên tham gia cả hai đợt, phải ghi nhận rõ số lượng người trùng lặp trong báo cáo.
- **Giới hạn suy luận (`INV-10`):** Do cỡ mẫu nhỏ (5–10 người), khảo sát chỉ nhằm **thống kê mô tả** (descriptive statistics), không thực hiện suy rộng tổng thể hoặc khẳng định ý nghĩa thống kê vượt quá cỡ mẫu.

---

## 2. Quy trình thực hiện cho mỗi người tham gia (10–15 phút)

1. **Bước 1 — Hướng dẫn và làm quen (không tính giờ):**
   - Người tham gia mở ứng dụng trên điện thoại của mình (ghi nhận loại thiết bị, hệ điều hành, trình duyệt), đăng nhập tài khoản thử nghiệm (hoặc mã phiên khảo sát `U-01`..`U-10`).
   - Thực hiện **1 giao dịch nháp làm quen** cho mỗi cách (nhập tay và giọng nói) và **cấp quyền microphone trước** để thời gian cấp quyền hệ điều hành không làm lệch kết quả đo.
2. **Bước 2 — Thực hiện Khối 1 (phương thức đầu tiên theo bảng phân công AB/BA):**
   - Ứng dụng hiển thị lần lượt từng thẻ tình huống trong **Bộ 5 giao dịch chuẩn**.
   - Người tham gia bấm nút **“Bắt đầu”** trên thẻ, nhập giao dịch theo phương thức được chỉ định, kiểm tra/sửa (nếu cần) và bấm **“Xác nhận lưu”**.
3. **Bước 3 — Nghỉ ngắn (30–60 giây) và thực hiện Khối 2 (phương thức còn lại):**
   - Thực hiện cùng bộ 5 giao dịch chuẩn bằng phương thức thứ hai.
4. **Bước 4 — Điền phiếu đánh giá mức độ hài lòng (Likert 5 mức + 2 câu hỏi mở ngắn).**

---

## 3. Bảng phân công thứ tự AB/BA cố định trước khi chạy

Danh sách thứ tự được ấn định trước khi mời người tham gia; mỗi tình nguyện viên nhận mã theo đúng thứ tự đăng ký:

| Mã người dùng | Nhóm thứ tự | Khối 1 (Thực hiện trước) | Khối 2 (Thực hiện sau) |
|---|---|---|---|
| `U-01` | AB (`M → V`) | Nhập tay (Manual) | Nhập giọng nói (Voice AI) |
| `U-02` | BA (`V → M`) | Nhập giọng nói (Voice AI) | Nhập tay (Manual) |
| `U-03` | AB (`M → V`) | Nhập tay (Manual) | Nhập giọng nói (Voice AI) |
| `U-04` | BA (`V → M`) | Nhập giọng nói (Voice AI) | Nhập tay (Manual) |
| `U-05` | AB (`M → V`) | Nhập tay (Manual) | Nhập giọng nói (Voice AI) |
| `U-06` | BA (`V → M`) | Nhập giọng nói (Voice AI) | Nhập tay (Manual) |
| `U-07` | AB (`M → V`) | Nhập tay (Manual) | Nhập giọng nói (Voice AI) |
| `U-08` | BA (`V → M`) | Nhập giọng nói (Voice AI) | Nhập tay (Manual) |
| `U-09` | AB (`M → V`) | Nhập tay (Manual) | Nhập giọng nói (Voice AI) |
| `U-10` | BA (`V → M`) | Nhập giọng nói (Voice AI) | Nhập tay (Manual) |

---

## 4. Bộ 5 giao dịch chuẩn (dạng thẻ tình huống trung tính)

> **Nguyên tắc thiết kế thẻ tình huống:** Trình bày thông tin dạng bảng/gạch đầu dòng trung tính (không viết sẵn câu thoại mẫu) để người dùng diễn đạt tự nhiên theo cách nói tiếng Việt của riêng họ khi thử chế độ giọng nói, đồng thời có đủ dữ kiện để đối chiếu độ chính xác sau khi lưu.

| Mã thẻ | Loại | Số tiền | Thời điểm | Danh mục đích | Nội dung / Ngữ cảnh giao dịch |
|---|---|---|---|---|---|
| `T1` | Chi tiêu (`expense`) | 45.000 VNĐ | Hôm nay | `Ăn uống` | Ăn sáng phở bò |
| `T2` | Chi tiêu (`expense`) | 60.000 VNĐ | Hôm qua | `Di chuyển` | Đổ xăng xe máy |
| `T3` | Chi tiêu (`expense`) | 125.000 VNĐ | Hôm nay | `Hóa đơn & Tiện ích` | Đóng tiền nước sinh hoạt |
| `T4` | Chi tiêu (`expense`) | 250.000 VNĐ | Hôm kia | `Mua sắm` | Mua áo sơ mi trên Shopee |
| `T5` | Thu nhập (`income`) | 1.500.000 VNĐ | Hôm nay | `Lương & Trợ cấp` | Nhận tiền làm thêm tuần này |

---

## 5. Định nghĩa biến đo tự động trong ứng dụng

Ứng dụng tự động ghi nhận các chỉ số sau cho từng cặp `(user_code, task_id, method)`:

| Biến đo | Đơn vị | Định nghĩa vận hành chính xác |
|---|---|---|
| `completion_time_ms` | mili-giây | Khoảng thời gian từ sự kiện bấm nút **“Bắt đầu”** đến khi request lưu giao dịch trả về thành công. Với chế độ giọng nói, thời gian này **bao gồm** thời gian ghi âm, thời gian chờ AI xử lý (`ai_wait_ms`) và thời gian người dùng kiểm tra/chỉnh sửa bản nháp. Nếu xảy ra lỗi kỹ thuật khiến phải thử lại, thời gian thử lại **vẫn được tính** vào tổng thời gian hoàn thành. |
| `action_count` | số lần | Tổng số sự kiện tương tác chủ động của người dùng được ứng dụng ghi nhận: (1) chạm vào nút/control tương tác, (2) nhập và chốt một trường văn bản/số, (3) chọn một tùy chọn từ danh sách (loại, danh mục, ngày), (4) chạm bắt đầu/dừng ghi âm, (5) chạm xác nhận lưu. **Không tính** thao tác cuộn màn hình (`scroll`) hoặc thao tác mở/đóng bàn phím hệ điều hành. |
| `ai_wait_ms` | mili-giây | Thời gian chờ mạng + STT + LLM tính từ lúc dừng ghi âm đến khi bản nháp hiển thị (bằng `0` ở chế độ nhập tay). |
| `edit_count` | số trường | Số trường thông tin người dùng phải chỉnh sửa lại trên màn hình bản nháp AI trước khi bấm xác nhận (ví dụ sửa danh mục hoặc số tiền). |
| `tech_error_count` | số lần | Số lần xảy ra lỗi kỹ thuật (mất mạng, lỗi micro, timeout STT/LLM, lỗi schema) trong lượt thực hiện thẻ đó — ghi nhận và báo cáo riêng. |
| `field_accuracy` | đúng / sai | Đối chiếu bản ghi thực tế đã lưu trong CSDL với 5 thẻ tình huống chuẩn (`T1`–`T5`). |

---

## 6. Phiếu khảo sát hài lòng sau thử nghiệm (Likert 5 mức)

Thang điểm: **1 = Hoàn toàn không đồng ý**, **2 = Không đồng ý**, **3 = Trung lập**, **4 = Đồng ý**, **5 = Hoàn toàn đồng ý**.

| Mã | Phát biểu đánh giá | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| `Q1` | Chức năng nhập giao dịch bằng giọng nói dễ hiểu và dễ thao tác trên điện thoại. | ○ | ○ | ○ | ○ | ○ |
| `Q2` | Tôi cảm thấy nhập bằng giọng nói nhanh và ít thao tác hơn so với nhập tay truyền thống. | ○ | ○ | ○ | ○ | ○ |
| `Q3` | Màn hình bản nháp cho phép kiểm tra và sửa thông tin trước khi lưu giúp tôi yên tâm hơn khi dùng AI. | ○ | ○ | ○ | ○ | ○ |
| `Q4` | Khi AI nhận dạng hoặc phân loại chưa đúng, việc chỉnh sửa lại trên bản nháp diễn ra thuận tiện. | ○ | ○ | ○ | ○ | ○ |
| `Q5` | Tôi sẵn sàng sử dụng chức năng nhập chi tiêu bằng giọng nói này trong ghi chép hằng ngày. | ○ | ○ | ○ | ○ | ○ |

**Câu hỏi mở ngắn (tùy chọn):**
- `O1`: Điểm nào bạn thấy hài lòng nhất khi nhập giao dịch bằng giọng nói?
- `O2`: Bạn gặp khó khăn, lỗi hoặc điểm bất tiện nào cần cải thiện nhất?

---

## 7. Kế hoạch tổng hợp số liệu cho Chương Đánh giá

1. **Bảng so sánh ghép cặp (Paired Descriptive Summary):** Trình bày trung vị (Median), khoảng tứ phân vị (IQR), trung bình (Mean), độ lệch chuẩn (SD), giá trị nhỏ nhất–lớn nhất của `completion_time_ms` và `action_count` giữa **Nhập tay** và **Giọng nói** trên toàn bộ `N × 5` giao dịch (và tách riêng trung bình trên từng người tham gia `U-01`..`U-N`).
2. **Phân tích cấu phần thời gian ở chế độ giọng nói:** Tách tỷ trọng thời gian ghi âm, thời gian chờ AI (`ai_wait_ms`) và thời gian kiểm tra/chỉnh sửa để giải thích nguyên nhân thực tế nếu giọng nói nhanh hơn hoặc chậm hơn nhập tay.
3. **Báo cáo lỗi và sửa đổi:** Báo cáo riêng tổng `tech_error_count`, phân bố `edit_count` và phân bố điểm Likert `Q1`–`Q5`.
4. **Hạn chế phương pháp:** Nêu rõ cỡ mẫu nhỏ (5–10 người), bối cảnh thử nghiệm trên giao dịch mô phỏng và sự khác biệt giữa thiết bị thực tế của tình nguyện viên.
