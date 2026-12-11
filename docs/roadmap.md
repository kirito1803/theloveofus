# Roadmap

Trạng thái: `[ ]` chưa làm, `[~]` đang làm, `[x]` xong. Cập nhật cuối mỗi việc.

## Phase 0: Nền
- [ ] Tạo repo, chốt host web
- [ ] Project Firebase, bật Auth (whitelist 2 người) và Firestore
- [~] `firebase/firestore.rules` (mô hình members, đã viết; chờ chạy `npm run test:rules` và deploy)
- [ ] Worker khung: CORS, kiểm tra token, đọc config
- [ ] Bucket R2
- [ ] Telegram bot nhận tin và kiểm tra whitelist
- [x] Khung web: hash routing, đọc `config`, lớp dữ liệu mock/firestore (xem `frontend-contract.md`)
- [x] Khung web: đăng nhập (Firebase Auth email/mật khẩu), Cloud và Emulator (người dùng xác nhận)

## Phase 1: Finance
- [x] Finance R01: dashboard read-only, mock + seed Emulator, adapter đọc; người dùng xác nhận
- [~] Finance R02: mock UX, quick add, sửa/xóa giao dịch mới, tài khoản/quỹ mẫu, cá nhân/chung; chờ test local và duyệt UX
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

- [~] Finance Live Pilot R03: cloud opt-in, isolated collections and atomic append; awaiting local integration/security verification before real data.


## Finance R03.1 — Live CRUD (2026-12-11)

Cloud live mặc định trong browser; localhost ?finance=mock giữ mock; ?backend=emulator giữ R01, thêm &finance=live cho live sandbox. Không seed, không reset Cloud, không fallback. deleteTransaction(id) chỉ người tạo; Firestore transaction đảo delta của số dư và xóa giao dịch gốc cùng projection nếu có. Nếu xóa thu nhập dẫn đến số dư âm, từ chối toàn bộ. last_entry là ID lần biến động gần nhất (có thể trỏ tới giao dịch đã xóa), không dùng làm khóa ngoại. Không đổi số dư đầu kỳ, không sửa giao dịch hoặc xóa tài khoản/quỹ/hóa đơn. Xóa vĩnh viễn; xác nhận trước khi xóa. Hóa đơn đánh dấu đã trả độc lập, xóa giao dịch không bỏ dấu đã trả. Chưa backup tự động; chỉ deploy sau khi kiểm thử rules cô lập và kiểm tra rules Cloud hiện có.


## Finance R04 rehearsal

Sandbox Firestore riêng, chỉ localhost Emulator; R03.1 Cloud giữ nguyên. Tách phần sở hữu tiền, kỳ quỹ, góp/ứng/hoàn, nợ và thống kê. Chi tiết và migration gate: `docs/features/finance-r04.md`. Chưa bật production.


## Finance R05 — Cloud pilot (2026-12-11)

R04 model qua API Node localhost tin cậy, Firebase Admin SDK; không mở quyền client R05. Namespace finance_r05_private/{uid}, finance_r05_shared/main, finance_r05_commands/{uid}/entries/{id}. Xác thực token, đúng cặp UID, active membership, custodian cố định, transaction + idempotency receipt. Không seed/migrate R03.1; snapshot đầu kỳ tự đối soát, R05 không dùng song song R03.1. Giới hạn kích thước state và chưa archive. Xem docs/features/finance-r05.md. Chưa kiểm thử Cloud/Emulator tích hợp ở máy tác giả patch.


## Finance R05 canonical — 2026-12-11

Finance chỉ dùng R05 ledger gateway.

- Cloud mặc định.
- ?backend=emulator để thử nghiệm.
- Không fallback mock hoặc R01–R04.
- API vẫn cần chạy trên localhost.
- UI tại web/src/pages/finance.js.
- Core model tại web/src/lib/finance-ledger.js.
- Revision cũ được sao lưu source trước khi bỏ khỏi runtime.
- Không xóa hay migrate collection Cloud cũ.
- Không sửa Firestore Rules.
- Kỳ và tab đang xem lưu trong sessionStorage.
- Không lưu số dư trong sessionStorage.
- Chưa archive CSV/Drive.
- Chưa hỗ trợ truy cập từ xa.

