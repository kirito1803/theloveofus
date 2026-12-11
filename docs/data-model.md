# Data model (Firestore)

Quy ước chung:
- Firestore chỉ lưu **text**. Ảnh ở R2, document giữ key và metadata.
- Tiền: số nguyên VND, field đặt tên `amount` (hoặc `*_amount`).
- Thời gian: Firestore `Timestamp`, lưu UTC. Ngày thuần (anniversary) lưu chuỗi `YYYY-MM-DD`. Tháng lưu `YYYY-MM`.
- `created_at`, `created_by` (uid) có trên mọi document do người dùng tạo.
- Đường dẫn Firestore luân phiên collection/document, vì vậy giao dịch nằm ở collection gốc và lọc theo field `month`.
- Thay đổi schema phải cập nhật file này và `firebase/firestore.rules`.

## Collections

### `members/{uid}`
`active` (boolean). Quyết định quyền truy cập (ADR 0006). Chỉ quản trị viên tạo bằng console/Admin SDK; client chỉ đọc document của chính mình.

### `couple/main`
`start_date` (YYYY-MM-DD), `members` (mảng 2 uid), `names` (map uid → tên hiển thị).

### `settings/{uid}`
Setting riêng từng người, mặc định ở `config/user.defaults.json`: `display_name`, `timezone`, `locale`, `telegram_chat_id`, `notifications`, `theme`.

### Finance
- `accounts/{id}`: `name`, `balance`, `kind` (cash|bank|ewallet), `updated_at`.
- `funds/{id}`: `name`, `kind` (bill|spending|saving|date), `reserved_amount`, `target_amount?`, `rule` (tỷ lệ hoặc cố định).
- `bills/{id}`: `name`, `amount`, `due_day` hoặc `due_date`, `recurrence` (none|monthly|yearly), `fund_id`, `paid_months` (mảng YYYY-MM).
- `transactions/{id}`: `amount`, `type` (expense|income|transfer), `category`, `merchant?`, `note?`, `date`, `month` (YYYY-MM), `paid_by` (uid), `account_id?`, `fund_id?`, `source` (web|telegram_text|telegram_receipt), `telegram_message_id?`, `receipt_hash?`, `items?` (mảng chuỗi ngắn), `created_at`.
- `monthly_summaries/{YYYY-MM}`: `total_expense`, `total_income`, `by_category` (map), `by_person` (map uid → số tiền). Cập nhật bằng cộng dồn khi ghi giao dịch.

### Diary
- `diary_entries/{id}`: `date`, `title`, `raw_text`, `ai_text?`, `mode` (detailed|brief), `media_keys` (mảng key R2), `mood?`, `created_by`.
- `media/{id}`: `r2_key`, `thumb_key?`, `width`, `height`, `bytes`, `telegram_file_unique_id?`, `source` (telegram|web|stock), `attribution?`.

### Calendar và Counting
- `events/{id}`: `title`, `date`, `time?`, `type` (anniversary|date|milestone|other), `recurrence` (none|yearly), `pinned`, `place?`, `invitation` (`{kind: "template"|"html", template_id?, html?}`).
- Mốc đếm ngày được tính từ `couple/main.start_date` và `config.counting`, không lưu thành document trừ mốc tùy chỉnh (`type: milestone`).

### Chat
- `messages/{id}`: `from`, `to`, `text`, `effect?`, `created_at`, `read_at?`.

### Pet
- `pet_state/{uid}`: `name`, `species`, `mood`, `last_action`, `updated_at`.
- `pet_events/{id}`: `from`, `to`, `type` (kiss|hug|feed|play), `created_at`, `seen_at?`.

### Map
- `distance/current`: `km` (đã làm tròn), `updated_at`, `positions` (map uid → `{lat, lng}` làm tròn theo `config.map.round_to_km`).

### Checklist
- `lists/{id}`: `type` (goals|grocery), `title`, `year?`.
- `lists/{id}/items/{itemId}`: `text`, `done`, `done_by?`, `done_at?`, `assignee?`.

## Chỉ mục gợi ý
- `transactions`: `month` + `date` (desc); `month` + `category`.
- `events`: `date` (asc).
- `messages`: `created_at` (desc).
- `pet_events`: `to` + `created_at` (desc); lọc `seen_at` ở client (khớp `firestore.indexes.json`).

## Finance R01 — preview Emulator (10/12/2026)

Dùng các collection Finance hiện có. Chỉ trên project demo-theloveofus, các document seed có ID tiền tố demo- và field boolean demo: true. Accounts, funds, bills dùng ID ổn định; transactions có ID demo-YYYY-MM-tN; monthly_summaries dùng ID demo-YYYY-MM và field month. paid_by = u1/u2 là nhãn giả, không phải UID thật. Date của giao dịch mẫu là YYYY-MM-DD để tương thích contract hiện tại. Số dư mẫu là snapshot, không suy ra từ lịch sử thu chi mẫu.

Rules local chỉ cho member active đọc document demo; query list bắt buộc where demo == true. Mọi client write vẫn bị khóa. Production rules chỉ cho đọc membership của chính mình, chưa mở Finance. Không dùng schema demo cho dữ liệu thật; owner/scope/visibility và tổng hợp riêng/chung sẽ được thiết kế, kiểm thử trước khi bật ghi.


## Finance R02 — mock UX preview

R02 dùng lớp getFinancePreview() tùy chọn riêng của mock provider, giữ nguyên sáu method bắt buộc và seed R01. Không đổi Firestore schema/rules; Emulator vẫn hiển thị R01 read-only. Preview tạo snapshot dữ liệu giả trong bộ nhớ; không lưu localStorage/Cloud. Hai vai u1/u2 chỉ dùng để thử giao diện, không phải UID hoặc security boundary. Không gian cá nhân chỉ hiện tài khoản/quỹ cá nhân và giao dịch cá nhân của vai đó. Không gian chung hiện tài khoản/quỹ chung và mọi giao dịch được chia sẻ, gồm khoản chi từ tài khoản riêng; không đồng nhất tổng chi với số dư chung. Giao dịch tài khoản chung phải chia sẻ, giao dịch tài khoản riêng mặc định riêng tư. Chỉ sửa/xóa giao dịch mới của chính vai tạo; số dư thay đổi theo delta, không đối soát lịch sử fixture. Tài khoản/quỹ mới có số tiền ban đầu giả; chỉ chủ sở hữu sửa metadata, không đổi phạm vi hoặc reset số dư. Góp quỹ, chuyển khoản, phân quyền thật, xóa tài khoản/quỹ và cập nhật số dư thủ công chưa triển khai.


## Finance Live Pilot R03 (2026-12-11)

Opt-in localhost via ?finance=live#/finance (Cloud); add backend=emulator for sandbox. No automatic fallback. UID is Auth UID; active membership is required on every rules request. New collections finance_accounts, finance_transactions, finance_shared_entries, finance_funds, finance_bills. No seed or migration; create documents through UI. Account has opening_balance, balance, last_entry, immutable owner/scope/created_at. Transaction append-only and linked atomically to balance; negative balance rejected. Personal transaction remains private even when shared: matching sanitized projection (no account_id or balance) is created atomically. Shared-account transaction is visible to both; private wallet details are never queried by partner. Account and fund metadata owner-only. Bills manual paid status, no balance debit; record expense first. Fund reserved_amount is tracking only, no transfer. Pilot totals computed client-side from authorized current-month entries (queries currently fetch authorized scope history); no monthly_summaries until consistent write design. Dates/calendar validity checked by client; rules enforce date/month shape, positive integer money, categories and ownership. Categories whitelist in rules mirrors config/categories.json; update together. No transaction edit/delete, transfer, recurring auto debit, backup or realtime yet. Existing mock and R01 unchanged. Production deploy must follow isolated rules test and two-user verification; no real finance data in repo.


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

