# Couple pet

- Mỗi người một pet (`pet_state/{uid}`: tên, loài, mood).
- Tương tác (kiss, hug, feed, play) ghi vào `pet_events`. Pet của người gửi chạy animation tới pet người nhận; người nhận thấy khi mở web, rồi `seen_at` được set để không phát lại.
- Thông báo qua Telegram như chat.
- Dùng sprite CSS hoặc Lottie, không dùng game engine hay canvas phức tạp ở bản đầu.
- Sự kiện hết hạn sau `config.pet.event_ttl_hours`.

## Tiêu chí xong (MVP)
- [ ] 1 loài pet, 2 tương tác
- [ ] Hiển thị chéo giữa hai người
- [ ] Không phát lại sự kiện đã xem
