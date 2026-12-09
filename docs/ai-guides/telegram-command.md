# Thêm lệnh hoặc luồng cho bot

1. Mọi update phải qua kiểm tra: header secret của webhook và `ALLOWED_TELEGRAM_USER_IDS`. Người lạ bị bỏ qua im lặng.
2. Hành động ghi dữ liệu phải có bước xác nhận bằng nút inline (callback), trừ khi ghi nhận thuần túy không thể sai (ví dụ thêm grocery).
3. Xử lý idempotent: Telegram có thể gửi lại update; dùng `update_id` hoặc `file_unique_id` để chống trùng.
4. Ảnh: chọn phiên bản ảnh Telegram phù hợp theo config (không resize trong Worker, CPU free chỉ 10 ms); không lưu ảnh hóa đơn lâu dài (ADR 0003).
5. Trả lời ngắn, tiếng Việt, nêu rõ kết quả hoặc lỗi.
6. Ghi lại lệnh mới vào `docs/features/<trang>.md`.
