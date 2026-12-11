# Config

- `app.config.json`: tham số kỹ thuật dùng chung, **commit được**. Không chứa secret hay thông tin cá nhân.
- `app.config.schema.json`: JSON Schema để validate. Mọi tham số mới phải được thêm vào schema.
- `user.defaults.json`: mặc định cho setting từng người. Giá trị thật nằm ở Firestore `settings/{uid}`.
- `categories.json`: danh mục chi tiêu và thu nhập.

Các giá trị mặc định là đề xuất ban đầu, chỉnh theo thực tế sử dụng.

## Các tham số chính

### `receipt`
| Tham số | Ý nghĩa |
|---|---|
| `image.max_long_edge_px` | Từ Telegram: Worker chọn phiên bản ảnh Telegram gần nhất không vượt giá trị này (không resize, vì Worker free chỉ có 10 ms CPU). Từ web: cạnh dài tối đa khi nén ở client (px) |
| `image.format`, `image.quality` | Định dạng và chất lượng nén |
| `buffer.keep_original_minutes` | Số phút giữ ảnh gốc tạm trong R2 để chạy lại OCR khi bấm Sửa. `0` = không giữ |
| `buffer.delete_after_confirm` | Xóa ảnh ngay khi bấm Lưu hoặc Bỏ |
| `buffer.storage_prefix` | Prefix R2 của ảnh buffer |
| `buffer.safety_net_ttl_days` | Lifecycle rule R2 (tính theo ngày) làm lưới an toàn. Việc xóa chính xác theo phút do cron của Worker |
| `extraction.require_confirm` | Bắt buộc xác nhận trước khi ghi |
| `extraction.dedupe_by` | Cách chống gửi trùng |
| `extraction.text_parse_first` | Thử parse text như `cafe 45k` bằng quy tắc trước khi gọi AI |

### `diary`
| Tham số | Ý nghĩa |
|---|---|
| `photo.*` | Kích thước, định dạng, chất lượng và thumbnail ảnh diary |
| `ai_expand.max_words` | Độ dài tối đa đoạn AI hoàn thiện |
| `ai_expand.keep_original` | Luôn giữ bản gốc người dùng viết |
| `stock_photo.*` | Bật/tắt ảnh minh họa open source và nhà cung cấp |

### Các nhóm khác
- `finance`: tiền tệ, ngày bắt đầu tháng tài chính, cửa sổ nhìn trước hóa đơn, khoảng thời gian thống kê mặc định.
- `calendar.reminders`: các mốc nhắc trước sự kiện (phút).
- `counting`: các mốc số ngày và có hiển thị kỷ niệm theo năm hay không.
- `chat`: chu kỳ polling (nếu cần), danh sách hiệu ứng, có kèm nội dung tin trong thông báo hay không.
- `pet`: thời hạn sự kiện, các tương tác.
- `map`: mức làm tròn tọa độ (km) và tần suất cập nhật tối thiểu.
- `backup`: chu kỳ, nơi lưu, định dạng, các collection được export.
- `notifications.channel`: kênh thông báo.

## Setting từng người (`user.defaults.json`)
Tên hiển thị, múi giờ, ngôn ngữ, Telegram chat ID, theme, bật/tắt từng loại thông báo, tài khoản và danh mục mặc định khi nhập chi tiêu, chia sẻ khoảng cách hay không. Telegram chat ID là dữ liệu cá nhân: chỉ lưu ở Firestore, không đưa vào repo.

## Quy trình thêm tham số
Xem `docs/ai-guides/add-config-param.md`.

- `finance.r05`: cổng API/web (TCP), giới hạn request và state JSON (byte); riêng pilot localhost, không chứa UID hoặc secret.
