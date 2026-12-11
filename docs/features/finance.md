# Finance

Ưu tiên số 1. Dữ liệu: `accounts`, `funds`, `bills`, `transactions`, `monthly_summaries` (xem `../data-model.md`).

## Mục 1: Số dư và chia quỹ
- Nhập số dư từng account (ví, ngân hàng, tiền mặt).
- Quỹ (fund): hóa đơn, chi tiêu, tiết kiệm, date. Hóa đơn dự tính có số tiền, hạn, chu kỳ lặp lại.
- Khi nhập thu nhập mới, hệ thống gợi ý chia vào các quỹ (theo hóa đơn sắp tới và tỷ lệ), người dùng chỉnh rồi xác nhận.
- Chỉ số chính: **tiền thực sự tiêu được** = tổng số dư − tổng tiền đã giữ cho hóa đơn sắp tới.
- Quỹ tiết kiệm chỉ để minh họa quá trình: thanh tiến độ tới mục tiêu và biểu đồ tích lũy theo tháng.

## Mục 2: Nhập chi tiêu
- Từ web: form nhanh.
- Từ Telegram:
  - Text: `cafe 45k`, `grab 82k #date`. Parse bằng quy tắc trước, chỉ gọi AI khi không parse được.
  - Ảnh hóa đơn: luồng ở `../architecture.md`. Luôn có bước **Lưu / Sửa / Bỏ**.
- Người chi tự gán theo Telegram user ID của người gửi.
- Chống trùng bằng `receipt_hash` / `file_unique_id`.
- Không lưu ảnh hóa đơn (ADR 0003).

## Thống kê
- Theo danh mục, theo tháng, theo người, so với ngân sách quỹ.
- Đọc từ `monthly_summaries`, không quét toàn bộ `transactions`.

## Tham số cấu hình
`config.receipt.*`, `config.finance.*`, `config/categories.json`.

## Tiêu chí xong (MVP)
- [ ] Nhập tay account, fund, bill, giao dịch
- [ ] Chỉ số "tiền thực sự tiêu được" đúng
- [ ] Bot nhận text và ảnh, có xác nhận
- [ ] Thống kê tháng
- [ ] Backup export chạy được


## Finance R02 — mock UX preview

R02 dùng lớp getFinancePreview() tùy chọn riêng của mock provider, giữ nguyên sáu method bắt buộc và seed R01. Không đổi Firestore schema/rules; Emulator vẫn hiển thị R01 read-only. Preview tạo snapshot dữ liệu giả trong bộ nhớ; không lưu localStorage/Cloud. Hai vai u1/u2 chỉ dùng để thử giao diện, không phải UID hoặc security boundary. Không gian cá nhân chỉ hiện tài khoản/quỹ cá nhân và giao dịch cá nhân của vai đó. Không gian chung hiện tài khoản/quỹ chung và mọi giao dịch được chia sẻ, gồm khoản chi từ tài khoản riêng; không đồng nhất tổng chi với số dư chung. Giao dịch tài khoản chung phải chia sẻ, giao dịch tài khoản riêng mặc định riêng tư. Chỉ sửa/xóa giao dịch mới của chính vai tạo; số dư thay đổi theo delta, không đối soát lịch sử fixture. Tài khoản/quỹ mới có số tiền ban đầu giả; chỉ chủ sở hữu sửa metadata, không đổi phạm vi hoặc reset số dư. Góp quỹ, chuyển khoản, phân quyền thật, xóa tài khoản/quỹ và cập nhật số dư thủ công chưa triển khai.


## Finance Live Pilot R03 (2026-12-11)

Opt-in localhost via ?finance=live#/finance (Cloud); add backend=emulator for sandbox. No automatic fallback. UID is Auth UID; active membership is required on every rules request. New collections finance_accounts, finance_transactions, finance_shared_entries, finance_funds, finance_bills. No seed or migration; create documents through UI. Account has opening_balance, balance, last_entry, immutable owner/scope/created_at. Transaction append-only and linked atomically to balance; negative balance rejected. Personal transaction remains private even when shared: matching sanitized projection (no account_id or balance) is created atomically. Shared-account transaction is visible to both; private wallet details are never queried by partner. Account and fund metadata owner-only. Bills manual paid status, no balance debit; record expense first. Fund reserved_amount is tracking only, no transfer. Pilot totals computed client-side from authorized current-month entries (queries currently fetch authorized scope history); no monthly_summaries until consistent write design. Dates/calendar validity checked by client; rules enforce date/month shape, positive integer money, categories and ownership. Categories whitelist in rules mirrors config/categories.json; update together. No transaction edit/delete, transfer, recurring auto debit, backup or realtime yet. Existing mock and R01 unchanged. Production deploy must follow isolated rules test and two-user verification; no real finance data in repo.


## Finance R03.1 — Live CRUD (2026-12-11)

Cloud live mặc định trong browser; localhost ?finance=mock giữ mock; ?backend=emulator giữ R01, thêm &finance=live cho live sandbox. Không seed, không reset Cloud, không fallback. deleteTransaction(id) chỉ người tạo; Firestore transaction đảo delta của số dư và xóa giao dịch gốc cùng projection nếu có. Nếu xóa thu nhập dẫn đến số dư âm, từ chối toàn bộ. last_entry là ID lần biến động gần nhất (có thể trỏ tới giao dịch đã xóa), không dùng làm khóa ngoại. Không đổi số dư đầu kỳ, không sửa giao dịch hoặc xóa tài khoản/quỹ/hóa đơn. Xóa vĩnh viễn; xác nhận trước khi xóa. Hóa đơn đánh dấu đã trả độc lập, xóa giao dịch không bỏ dấu đã trả. Chưa backup tự động; chỉ deploy sau khi kiểm thử rules cô lập và kiểm tra rules Cloud hiện có.


## Finance R04 rehearsal

Sandbox Firestore riêng, chỉ localhost Emulator; R03.1 Cloud giữ nguyên. Tách phần sở hữu tiền, kỳ quỹ, góp/ứng/hoàn, nợ và thống kê. Chi tiết và migration gate: `docs/features/finance-r04.md`. Chưa bật production.
