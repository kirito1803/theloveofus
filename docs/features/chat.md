# Chat

- Không cần streaming. Tin lưu ở `messages`, client dùng listener realtime của Firestore (hoặc polling theo `config.chat.poll_interval_sec` nếu dùng cách khác).
- Gửi từ web: ghi Firestore, rồi nhắn Telegram cho người còn lại (mặc định không kèm nội dung).
- Mỗi tin có `effect` tùy chọn (`config.chat.effects`); người nhận mở web thì effect chạy một lần.
- Web Push cho PWA là việc phase sau (iOS chỉ nhận push khi PWA đã cài ra màn hình chính).

## Tiêu chí xong (MVP)
- [ ] Gửi/nhận tin
- [ ] Thông báo qua Telegram
- [ ] Ít nhất 2 effect
