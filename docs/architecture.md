# Kiến trúc

## Thành phần

| Thành phần | Vai trò | Gói |
|---|---|---|
| Web tĩnh | Giao diện, đọc/ghi Firestore trực tiếp | GitHub Pages hoặc Cloudflare Pages |
| Firebase Auth | Đăng nhập, chỉ whitelist 2 tài khoản | Spark (free) |
| Firestore | Toàn bộ dữ liệu text, realtime listener | Spark (free) |
| Cloudflare Worker | API, Telegram webhook, gọi Claude, cấp link ảnh, cron backup | Workers free |
| Cloudflare R2 | Lưu ảnh (diary, thumbnail) và buffer ảnh hóa đơn tạm | Free tier |
| Claude API | Đọc hóa đơn (vision), hoàn thiện diary, sinh invitation | Trả theo dùng |
| Drive cá nhân | Backup export định kỳ | 5 GB |

## Sơ đồ

```
            ┌────────────── Web (static) ──────────────┐
            │  Firebase Auth      Firestore (rules)    │
            └──────┬───────────────────┬───────────────┘
                   │ REST (Bearer ID token)               │ SDK trực tiếp
                   ▼                                      │
   ┌──────────── Worker ─────────────┐                    │
   │ /telegram/webhook               │── ghi (REST) ─────▶│ Firestore
   │ /media/*   /ai/*   /export/*    │                    
   │ cron: cleanup buffer, backup    │──▶ R2 (ảnh)
   └───────┬───────────────┬─────────┘──▶ Drive (backup)
           │               │
           ▼               ▼
      Telegram Bot     Claude API
```

## Luồng chính

### Nhập hóa đơn qua Telegram
1. Người dùng gửi ảnh (hoặc text kiểu `cafe 45k`) cho bot.
2. Worker kiểm tra user ID nằm trong whitelist, kiểm tra trùng bằng `file_unique_id`.
3. Worker chọn phiên bản ảnh Telegram phù hợp (không vượt `config.receipt.image.max_long_edge_px`; không resize trong Worker vì gói free chỉ có 10 ms CPU), gửi Claude vision, nhận JSON (merchant, total, date, items, category_guess).
4. Bot trả tin kèm nút **Lưu / Sửa / Bỏ**.
5. Bấm Lưu: Worker ghi `transactions/{id}`, cộng dồn `monthly_summaries/{yyyy-mm}`, xóa ảnh buffer nếu `delete_after_confirm`.
6. Ảnh không được lưu lâu dài. Bản gốc vẫn còn trong lịch sử chat với bot, lưu `telegram_message_id` để lần ngược.

### Chat và thông báo
1. Web ghi `messages/{id}` thẳng vào Firestore.
2. Worker (hoặc client gọi `/notify`) nhắn Telegram cho người còn lại, không nhất thiết kèm nội dung.
3. Người nhận mở web, listener nhận tin và phát hiệu ứng một lần.

### Pet
Hành động ghi `pet_events/{id}` (`from`, `to`, `type`, `seen_at`). Người nhận thấy animation khi mở web, `seen_at` được set để không phát lại. Thông báo qua Telegram như chat.

### Ảnh diary
Ảnh gửi vào bot hoặc upload từ web: Worker cấp upload URL cho R2, ảnh được nén phía client. Document diary chỉ lưu `media_keys[]`.

### Backup
Cron của Worker hằng tháng xuất giao dịch, quỹ, hóa đơn ra CSV/JSON và đẩy lên Drive cá nhân.

## Bảo mật

- Security rules chỉ cho tài khoản có `members/{uid}.active == true` (ADR 0006, xem `firebase/firestore.rules`).
- Worker kiểm tra Firebase ID token cùng `members/{uid}` (hoặc Telegram user ID trong whitelist) trước khi làm bất cứ việc gì. CORS chỉ cho `WEB_ORIGIN`.
- Secret chỉ nằm ở Worker.
- HTML invitation do AI sinh render trong iframe `sandbox` không có `allow-scripts`.
- Map chỉ lưu khoảng cách và tọa độ đã làm tròn.

## Giới hạn cần nhớ (gói free, cần kiểm tra lại định kỳ)

- Firestore Spark: 1 GiB dữ liệu, 50K lượt đọc và 20K lượt ghi mỗi ngày.
- Cloud Functions không có trên Spark, vì vậy bot ở Worker.
- R2: 10 GB lưu trữ, 1 triệu thao tác ghi và 10 triệu thao tác đọc mỗi tháng, không phí tải xuống.
- Workers: 100K request mỗi ngày.
- GitHub Pages: site tối đa 1 GB, repo public với gói free.
