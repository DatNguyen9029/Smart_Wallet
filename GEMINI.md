---
description: Quy tắc Git bắt buộc — tạo nhánh riêng cho từng đầu việc và chia nhỏ commit theo từng bước hoàn chỉnh.
---

# Quy tắc Git (Branch & Commit)

- **Tạo nhánh riêng cho từng đầu việc:** Trước khi sửa code hoặc tài liệu, tách nhánh mới từ `main` với tiền tố rõ nghĩa (`feat/...`, `fix/...`, `docs/...`, `chore/...`). Không commit hoặc push trực tiếp lên `main` trừ khi người dùng yêu cầu rõ.
- **Chia nhỏ commit theo từng bước hoàn chỉnh:** Mỗi commit chỉ chứa một thay đổi logic độc lập (ví dụ tách riêng rule/backend, giao diện UI, tài liệu). Không dồn nhiều phần việc khác nhau vào một commit lớn.
- **Stage chọn lọc & kiểm tra trước commit:** Luôn chạy `git status --short` và `git diff --cached --stat` trước khi commit; chỉ stage đúng file thuộc phạm vi đầu việc (tuyệt đối không stage `.env*`, file ghi âm test hoặc thư mục minh chứng chưa được yêu cầu).
- **Kiểm thử trước khi push nhánh:** Khi có thay đổi mã nguồn, chạy đủ các cổng kiểm thử dự án (`npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`) trước khi push nhánh.
