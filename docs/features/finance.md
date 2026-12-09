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
