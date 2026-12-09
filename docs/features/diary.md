# Diary

- Hai chế độ: `detailed` (người dùng viết đầy đủ) và `brief` (vài dòng, AI hoàn thiện ngắn gọn, tối đa `config.diary.ai_expand.max_words` từ).
- Luôn lưu cả `raw_text` và `ai_text`; mặc định hiển thị bản AI kèm nút xem bản gốc.
- Ảnh: gửi vào Telegram bot (gắn vào entry theo caption hoặc ngày) hoặc upload từ web. Nén phía client, lưu R2, document giữ `media_keys`.
- Không có ảnh: AI trích từ khóa từ entry rồi tìm ảnh minh họa open source (Unsplash/Pexels), lưu kèm `attribution`.
- Dữ liệu: `diary_entries`, `media`.

## Tiêu chí xong (MVP)
- [ ] Viết, sửa, xem entry
- [ ] AI hoàn thiện kèm giữ bản gốc
- [ ] Ảnh qua bot và web
