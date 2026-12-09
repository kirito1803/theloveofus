# Data model (Firestore)

Quy ước chung:
- Firestore chỉ lưu **text**. Ảnh ở R2, document giữ key và metadata.
- Tiền: số nguyên VND, field đặt tên `amount` (hoặc `*_amount`).
- Thời gian: Firestore `Timestamp`, lưu UTC. Ngày thuần (anniversary) lưu chuỗi `YYYY-MM-DD`. Tháng lưu `YYYY-MM`.
- `created_at`, `created_by` (uid) có trên mọi document do người dùng tạo.
- Đường dẫn Firestore luân phiên collection/document, vì vậy giao dịch nằm ở collection gốc và lọc theo field `month`.
- Thay đổi schema phải cập nhật file này và `firebase/firestore.rules`.

## Collections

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
- `pet_events`: `to` + `seen_at`.
