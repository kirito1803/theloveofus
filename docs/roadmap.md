# Roadmap

Trạng thái: `[ ]` chưa làm, `[~]` đang làm, `[x]` xong. Cập nhật cuối mỗi việc.

## Phase 0: Nền
- [ ] Tạo repo, chốt host web
- [ ] Project Firebase, bật Auth (whitelist 2 người) và Firestore
- [ ] `firebase/firestore.rules` với UID thật, kiểm thử bằng emulator
- [ ] Worker khung: CORS, kiểm tra token, đọc config
- [ ] Bucket R2
- [ ] Telegram bot nhận tin và kiểm tra whitelist
- [x] Khung web: hash routing, đọc `config`, lớp dữ liệu mock/firestore (xem `frontend-contract.md`)
- [x] Khung web: đăng nhập (Firebase Auth email/mật khẩu), Cloud và Emulator (người dùng xác nhận)

## Phase 1: Finance
- [~] Finance R01: dashboard read-only, mock + seed Emulator, adapter đọc; chờ kiểm thử local
- [ ] Finance rules integration tests và owner/scope/visibility trước khi mở ghi thật
- [ ] Accounts, funds, bills (nhập tay)
- [ ] Chia quỹ và chỉ số "tiền thực sự tiêu được"
- [ ] Giao dịch nhập tay, `monthly_summaries`
- [ ] Bot nhập text (`cafe 45k`)
- [ ] Bot nhập ảnh hóa đơn + nút xác nhận
- [ ] Thống kê theo danh mục/tháng/người
- [ ] Quỹ tiết kiệm minh họa
- [ ] Backup export lên Drive

## Phase 2: Calendar, Counting, Checklist
- [ ] Calendar + anniversary + nhắc qua bot
- [ ] Counting và mốc tự sinh
- [ ] Checklist (mục tiêu năm, grocery) + lệnh bot thêm nhanh
- [ ] Invitation template, rồi invitation HTML tùy biến (sandbox)

## Phase 3: Diary
- [ ] Entry text, bản gốc + bản AI
- [ ] Ảnh qua bot và upload web
- [ ] Ảnh minh họa open source tự động

## Phase 4: Chat, Pet, Map
- [ ] Chat + thông báo Telegram + hiệu ứng
- [ ] Pet và `pet_events`
- [ ] Map khoảng cách
- [ ] (Tùy chọn) Web Push cho PWA
