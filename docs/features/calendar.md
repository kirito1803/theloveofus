# Calendar

- Loại sự kiện: anniversary (lặp hằng năm), date đã pin, mốc, khác (`events`).
- Invitation:
  - Template cố định: nhập tên, giờ, địa điểm, ra trang đẹp có link chia sẻ.
  - HTML tùy biến do AI sinh theo chủ đề buổi date. **Bắt buộc render trong iframe sandbox không có `allow-scripts`.**
- Bot nhắc trước sự kiện (mặc định 1 ngày và 1 giờ, xem `config.calendar.reminders`).
- Gắn với trang Counting (mốc tự sinh hiển thị trên lịch).

## Tiêu chí xong (MVP)
- [ ] CRUD sự kiện, hiển thị tháng
- [ ] Nhắc qua bot
- [ ] Invitation template
- [ ] Invitation HTML tùy biến (sandbox)
