# Finance R05 — Cloud pilot qua gateway localhost

R05 dùng model R04 đã có, không đưa rules sandbox lên Cloud. Đây là pilot giới hạn, không phải bản production public. API Node chỉ bind 127.0.0.1, xác minh Firebase ID token với checkRevoked, kiểm tra đúng hai UID cấu hình local + membership active, và giữ quyền chọn ngân hàng chung cho UID custodian được cấu hình. Mọi command validate và thực thi trong transaction của Admin SDK, lưu receipt theo UID/ID. Browser không có service account. Rules R05 deny direct read/write; chỉ gateway mới truy cập. API local CORS chỉ cho localhost/127.0.0.1 web port. Admin SDK bypass rules, do đó server là security boundary.

## Dữ liệu
- `finance_r05_private/{uid}`: owner, accounts (phần cá nhân), events, custody ID. Chỉ gateway trả state của UID được xác thực.
- `finance_r05_shared/main`: custodian, members, buckets, claims, contributions, events. Hai UID được cấu hình đọc qua gateway; không chứa số dư hoặc ID ví riêng.
- `finance_r05_commands/{uid}/entries/{id}`: fingerprint, created_at, receipt chống replay. Không lưu nội dung command.
- Tất cả dữ liệu R03/R04 giữ nguyên; không migrate tự động. R05 tạo state khi ghi lệnh đầu. Không seed Cloud.

## Nghiệp vụ
Kế thừa docs/features/finance-r04.md. R05 thêm `opening_shared` (chỉ custodian, quỹ đã lập kế hoạch nhưng chưa hoạt động; nhập phần tiền chung thực tế đã có, tính như carry), `reverse_shared` (chỉ người ghi, chi trực tiếp hoặc ứng chưa gửi hoàn), `reverse_contribution` (chỉ người gửi, chưa xác nhận nhận). Các nghiệp vụ đảo chỉ chỉnh sổ, không chuyển tiền thật. Đảo thu/chi cá nhân R04 giữ lại audit. Bản ghi shared expense đã đảo không tính vào báo cáo. Không hỗ trợ hủy hoàn đã gửi, hoàn một phần, gom/cấn trừ, chỉnh lại quỹ đầu kỳ, sửa kế hoạch nhiều kỳ một lần, backup, realtime, báo cáo tổng hợp riêng tư nâng cao. Không xóa vật lý lịch sử.

## Cutover
Chọn ngày bắt đầu, ghi lại hoặc backup dữ liệu R03 trước. Không nhập song song R03/R05. Ví ngân hàng custodian chỉ nhập phần tiền riêng (số dư thực tế trừ toàn bộ phần chung hiện đang giữ); tạo kế hoạch từng quỹ và nhập số dư chung đầu kỳ theo từng kỳ. Nếu dùng số dư hiện tại, không nhập lại lương hoặc góp/chi đã phản ánh trong số dư. Nếu muốn lịch sử tháng đầy đủ, đối soát số dư đầu tháng rồi nhập từng giao dịch. Nợ cũ nhập riêng, không ghi thu chi lại. Không suy đoán tiền chung từ reserved_amount R03.

## Giới hạn / bước sau
State R04 dạng document tổng hợp, chưa là per-event production storage. Giới hạn JSON 450000 byte/state; server từ chối ghi khi vượt. Không tự cắt lịch sử, chưa có archive 6 tháng, không phù hợp vận hành dài hạn. Cần migration sang per-event hoặc shards và summary/archive CSV trước khi dùng chính thức. Pilot chỉ dùng máy có gateway local; muốn hai thiết bị Internet cần trusted backend deploy riêng (Worker theo ADR hiện tại hoặc phương án được duyệt). Không mở port API ra mạng, không gửi service account cho người yêu. R03 cũ vẫn đọc/ghi theo rules cũ; đây là lựa chọn để không tự khóa hệ đang dùng, người dùng tự dừng nhập R03 khi test R05. Các thay đổi mới cần chạy unit test và smoke test hai UID trên Emulator trước Cloud.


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

