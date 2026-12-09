# 0002. Cloudflare Worker làm lớp API và bot
Trạng thái: Chấp nhận
Ngày: 2026-12-08

## Bối cảnh
Cloud Functions không có trên Firebase Spark, nhưng cần nơi chạy Telegram webhook, gọi Claude, cấp link ảnh và cron backup, mà không muốn gắn thẻ Firebase.

## Quyết định
Dùng Cloudflare Workers (gói free). Client đọc/ghi Firestore trực tiếp qua SDK và security rules cho các trang thường (chat, pet, checklist, calendar...). Worker chỉ lo bot, AI, ảnh, backup. Worker ghi Firestore bằng REST API với service account.

## Hệ quả
- Admin SDK không chạy tốt trên Workers, phải dùng REST API (phần ghi từ bot).
- Mọi secret nằm ở Worker.
- CORS chỉ cho `WEB_ORIGIN`.
