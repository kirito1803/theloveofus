# 0003. Không lưu ảnh hóa đơn lâu dài
Trạng thái: Chấp nhận
Ngày: 2026-12-08

## Bối cảnh
Mục đích chính của ảnh hóa đơn là ghi nhận số tiền. Lưu ảnh tốn dung lượng và có thể chứa thông tin nhạy cảm.

## Quyết định
- Chỉ lưu dữ liệu đã trích xuất và được xác nhận (số tiền, merchant, ngày, danh mục, ...).
- Ảnh đi qua Worker (chọn phiên bản ảnh Telegram phù hợp, không resize) rồi gửi Claude. Nếu cần chạy lại sau khi bấm **Sửa**, ảnh nằm tạm ở `tmp/receipts/` trong R2 trong `config.receipt.buffer.keep_original_minutes` phút.
- Xóa ảnh buffer ngay khi bấm Lưu hoặc Bỏ (`delete_after_confirm`). Cron của Worker dọn các ảnh quá hạn; lifecycle rule của R2 (thường tính theo ngày) là lưới an toàn cuối, đặt theo `safety_net_ttl_days`.
- Lưu `telegram_message_id` và `receipt_hash` trong giao dịch để lần ngược và chống trùng.

## Hệ quả
- Không có ảnh gốc để đối soát trong ứng dụng; bản gốc vẫn còn trong lịch sử chat với bot.
- Bước xác nhận bắt buộc, vì không còn nguồn để kiểm tra lại OCR.
