# 0001. Firestore chỉ lưu text, ảnh lưu ở Cloudflare R2
Trạng thái: Chấp nhận
Ngày: 2026-12-08

## Bối cảnh
Firebase Spark chỉ có 1 GiB Firestore, và Cloud Storage không có trên gói Spark (cần Blaze, gắn thẻ). Dung lượng chủ yếu đến từ ảnh, không phải text.

## Quyết định
- Firestore lưu toàn bộ dữ liệu text. Document diary chứa tiêu đề, nội dung và mảng key ảnh, không tách content và ảnh thành các collection riêng (mỗi lần mở một entry chỉ tốn một lượt đọc).
- Ảnh lưu ở Cloudflare R2 (free tier 10 GB, không phí tải xuống). Ảnh được nén phía client (xem `config.diary.photo`).

## Hệ quả
- Cần Worker để cấp upload/đọc URL cho R2.
- Cần kiểm tra R2 có yêu cầu phương thức thanh toán khi đăng ký hay không.
- Telegram `file_id` có thể lưu thêm làm bản dự phòng, nhưng không phải nguồn chính.
