# Brainstorm

Tài liệu ý tưởng gốc. Cập nhật khi có ý tưởng mới hoặc câu hỏi được giải quyết.

## Mục tiêu

Một web riêng cho hai người, dùng hằng ngày, nhập liệu nhanh qua Telegram, có AI hỗ trợ ở những chỗ tốn công (đọc hóa đơn, viết nhật ký, làm invitation). Không cần scale. Phần **Finance là quan trọng nhất**.

## Các trang và ý tưởng

### Diary
- Hai chế độ: viết chi tiết, hoặc ghi vài dòng rồi AI hoàn thiện ngắn gọn. Luôn giữ cả bản gốc lẫn bản AI.
- Ảnh gửi qua Telegram bot rồi gắn vào entry; thiếu ảnh thì AI tìm ảnh minh họa open source (ví dụ Unsplash, Pexels) theo từ khóa.

### Calendar
- Anniversary quan trọng, buổi date đã pin trước.
- Invitation: template đơn giản, hoặc đính kèm HTML tùy biến cho buổi date đó (render trong iframe sandbox).
- Nhắc trước sự kiện qua bot.

### Finance (ưu tiên số 1)
1. Theo dõi số dư được nhập vào, chia quỹ cho các hóa đơn dự tính trước.
2. Nhập chi tiêu nhanh: gửi ảnh hóa đơn hoặc text vào Telegram, AI trích xuất, người dùng xác nhận.
3. Thống kê mức chi tiêu; quỹ để dành chỉ để minh họa quá trình tiết kiệm.
- Ảnh hóa đơn không cần lưu, chỉ cần ghi nhận số tiền.

### Chat
- Không cần streaming. Khi một người gửi từ web, máy người kia nhận thông báo và hiệu ứng cho tin đó.

### Couple pet
- Mỗi người một pet. Hành động của pet mình (ví dụ hôn) hiển thị cho đối phương thấy và ngược lại.

### Map
- Lưu khoảng cách tương đối của hai người, không lưu vị trí chính xác.

### Counting
- Đi cùng lịch: số ngày quen nhau và các mốc đã đạt.

### Checklist
- Hai loại: mục tiêu trong năm, và danh sách cần mua (grocery).

## Quyết định đã chốt

- Firebase (Spark) chỉ lưu text. Ảnh ở Cloudflare R2. Xem ADR 0001.
- Cloudflare Worker làm lớp API và bot vì Cloud Functions không có trên gói Spark. Xem ADR 0002.
- Không lưu ảnh hóa đơn lâu dài. Xem ADR 0003.
- Drive cá nhân (5 GB) dùng làm nơi backup export chi tiêu. Xem ADR 0004.
- Host web trên GitHub Pages hoặc Cloudflare Pages (chưa chốt), xem câu hỏi mở bên dưới.

## Câu hỏi còn mở

- [ ] Drive 5 GB là dịch vụ nào (Google Drive, OneDrive, khác)? Quyết định cách Worker đẩy file backup.
- [ ] Host web: GitHub Pages (repo phải public) hay Cloudflare Pages (hỗ trợ repo private, cần kiểm tra khi tạo project)?
- [ ] R2 có yêu cầu thêm phương thức thanh toán lúc đăng ký không (cần kiểm tra).
- [ ] Thông báo: chỉ Telegram, hay thêm Web Push cho PWA sau này?
- [ ] Danh mục chi tiêu và quy tắc chia quỹ mặc định.
- [ ] Tên miền riêng (giúp tránh vấn đề đường dẫn con khi dùng PWA).

## Rủi ro

- Scope creep: tám trang là nhiều, làm từng trang một.
- Chi phí AI: dùng phiên bản ảnh Telegram nhỏ vừa đủ, cache kết quả.
- Backup: dữ liệu tài chính và kỷ niệm, cần export định kỳ.
- Lộ secret: chỉ để ở Worker.
- Firestore tính tiền theo lượt đọc: thống kê dùng document tổng hợp, không quét toàn bộ giao dịch.
