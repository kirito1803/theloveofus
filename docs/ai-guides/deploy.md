# Deploy

## Web
- GitHub Pages hoặc Cloudflare Pages (xem câu hỏi mở trong `docs/brainstorm.md`).
- Cần: base path đúng nếu site ở đường dẫn con, SPA fallback (`404.html` hoặc hash routing), domain đã nằm trong authorized domains của Firebase Auth.

## Worker
- `wrangler deploy` trong `worker/`.
- Secrets: `wrangler secret put <TÊN>` (tên theo `.env.example`).
- Kiểm tra CORS chỉ cho `WEB_ORIGIN`.
- Đặt lại webhook Telegram nếu đổi URL (kèm secret token).

## Firestore
- Chạy `npm run test:rules`, deploy rules và indexes, tạo `members/{uid}` (`active: true`) cho hai tài khoản.
- Google Cloud Console: giới hạn API key theo HTTP referrer của domain deploy; tắt đăng ký tự do trong Firebase Auth.

## R2
- Tạo bucket; đặt lifecycle rule cho prefix `tmp/receipts/` làm lưới an toàn (theo `config.receipt.buffer.safety_net_ttl_days`).

## Sau deploy
- Gửi thử một chi tiêu qua bot, kiểm tra thống kê tháng.
- Kiểm tra backup lần đầu xuất được file.
