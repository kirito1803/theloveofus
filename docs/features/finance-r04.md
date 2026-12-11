# Finance R04 — Đặc tả nghiệp vụ và sandbox

## Quy tắc đã mô tả bởi người dùng
- Mỗi người có ví thực tế: tiền mặt, ngân hàng; mở rộng được.
- Hai người góp tiền hàng tháng; tiền trọ và hóa đơn cho kỳ sau, tiền ăn/đi chợ, dating, đồ gia đình, y tế/khẩn cấp. Toàn bộ tiền chung đang tập kết ở ngân hàng của cô ấy.
- Người không giữ tiền có thể ứng bằng ví riêng cho chi chung, sau đó được hoàn từ tiền chung. Mua hộ mỹ phẩm/cá nhân tương tự nhưng hoàn từ tiền riêng người hưởng lợi. Ghi toàn bộ chi cá nhân để thống kê, không phải giám sát.

## Quyết định triển khai thử (cần hai người xác nhận)
- Kế hoạch tổng từng quỹ, mặc định chia đều 50/50. Nếu số lẻ, hai phần floor/ceil (chốt người chịu đồng lẻ sau); nhập số góp thực tế tùy ý. Không tự trừ tiền từ kế hoạch.
- Tiền chung là một phần số dư thật của ngân hàng người giữ, không phải một tài khoản ngân hàng thứ hai. Ví ngân hàng của người giữ chỉ nhập phần cá nhân; tổng hiển thị riêng cho người giữ = phần cá nhân + tiền chung đã nhận. Người còn lại chỉ xem phần chung.
- Người góp chuyển tiền ngoài app rồi ghi góp, người giữ xác nhận đã nhận. Phần người giữ tự góp từ chính ngân hàng giữ hộ là tái phân loại nội bộ, không tạo chuyển khoản ngân hàng. Chuyển từ ví khác vào ngân hàng giữ hộ trước khi góp.
- Quỹ có kỳ YYYY-MM riêng với ngày giao dịch. Trọ tháng sau chọn kỳ sau. Quỹ theo dõi mục tiêu, đã góp, tiền đang giữ, công nợ giữ chỗ, khả dụng. Đồ gia đình, dating, y tế có thể chuyển kỳ thủ công; tiền ăn dư giảm số cần góp kỳ tiếp theo khi chuyển kỳ. Không tự reset hoặc tự chi.
- Ứng hộ quỹ được ghi chi chung ngay nếu ngân sách đủ; khoản ứng là khoản phải hoàn, không phải chi cá nhân. Người giữ xác nhận đã chuyển hoàn; người ứng xác nhận đã nhận vào đúng ví. Không tính hoàn tiền lần hai. Không cho chi vượt phần quỹ khả dụng ở prototype.
- Mua hộ cá nhân tạo công nợ chờ người hưởng lợi xác nhận, khi xác nhận ghi chi phí vào tháng phát sinh gốc. Hoàn từ phần riêng của người đó, không đụng quỹ chung. Nợ gốc cũ được nhập riêng (không tạo tiền hoặc thu/chi), hai bên xác nhận. Không hạch toán lại khoản đã trả trước ngày bắt đầu nếu dùng số dư hiện tại.
- Cá nhân tự quản lý ví và khoản chi; tùy chọn chia sẻ từng khoản không có account_id/số dư. Khoản chia sẻ cá nhân không cộng vào thống kê chung. Công nợ mua hộ phải thấy được bởi hai người liên quan.
- Đảo giao dịch cá nhân trực tiếp bằng bút toán đối ứng, không xóa lịch sử. Chưa đảo các nghiệp vụ nhiều bên đã phát sinh; chưa hỗ trợ trả một phần, từ chối/huỷ yêu cầu, gom thanh toán, cấn trừ, điều chỉnh góp, đổi người giữ, đặt lịch góp, chia tỷ lệ tùy chỉnh, liên kết hóa đơn, chia nhiều danh mục, quỹ tiết kiệm cá nhân hoặc backup. Các nút xác nhận không chuyển tiền ngân hàng thật.

## Công thức và kiểm tra
- Cash riêng = tổng phần cá nhân trong các ví. Thu/chi tháng = tổng các entry loại income/expense (bao gồm bút toán đảo); góp, chuyển, hoàn, nợ gốc không phải thu/chi. Phải thu là số tiền chưa nhận (approved/sent); khoản chờ duyệt chưa ghi chi cá nhân. Tiền thực tế không gồm phải thu.
- Cash chung = tổng cash của bucket; khoản góp đã chuyển nhưng chưa nhận chưa tính cash chung; hiển thị riêng tiền đang chuyển. Available bucket = cash - tổng ứng chung approved chưa gửi hoàn. Khi gửi hoàn, cash và giữ chỗ cùng giảm; available không đổi. Thống kê chi chung theo ngày phát sinh, phân biệt kỳ ngân sách.
- Ví dụ A đi chợ 300k: ví A -300k, chi chung +300k, cash chung giữ nguyên, quỹ khả dụng -300k, phải hoàn +300k. Khi B chuyển hoàn: cash chung -300k, phải trả của quỹ giảm; khi A xác nhận nhận: ví A +300k, phải thu hết. Không thêm chi hay thu.
- Khi B mua từ ngân hàng giữ hộ cho cả hai, cash chung giảm trực tiếp, phần riêng của B không đổi. Khi B mua cho mình, phần riêng B giảm, cash chung không đổi.

## Kiến trúc thử nghiệm / giới hạn
R03.1 Cloud không bị thay đổi. Chế độ chỉ localhost + backend=emulator + finance=r04, project demo-theloveofus. Hai collection thử: finance_r04_private/{uid} (chỉ UID đó), finance_r04_shared/main (active members; chỉ hai người tham gia). State gồm account map, private events, custody account; shared members/custodian, buckets, contributions, claims, journal. Firestore transaction đọc state cá nhân + chung và ghi nguyên tử khi có thay đổi. Dùng state document tổng hợp để kiểm nghiệm nghiệp vụ; chưa phù hợp production (giới hạn 1 MiB, contention, rules chỉ kiểm tra owner và shape cơ bản; thành viên có thể gửi cập nhật shared ngoài UI). Không deploy các rule sandbox lên Cloud. Không tự chuyển hoặc xóa dữ liệu thật.

## Kế hoạch production sau nghiệm thu
Tách per-account/private ledger, common cash ledger, bucket theo kỳ, contribution intent/receipt, claim, settlement, projection, monthly summary thành document riêng; liên kết event ID/idempotency và rules getAfter hoặc backend đáng tin cậy kiểm tra từng transition. Cần kiểm thử hai UID, UID ngoài, concurrent update, retry, replay, cross-owner, giả mạo shared update, reversal, audit và giới hạn query; backup/restore trước khi cutover. Không đưa private wallet ID/số dư vào shared projection. Không cấp quyền đọc ví riêng người kia để hoàn tiền. Cập nhật ADR/schema và rules cùng lúc; chưa phát hành Cloud.

## Migration R03.1 (chưa chạy)
1. Đóng phiên nhập trong thời gian đối soát, backup đầy đủ các collection finance_* bằng cơ chế quản trị đáng tin cậy (bảo mật, không commit hoặc gửi token/UID/số dư lên repo). Không dùng seed Cloud.
2. Chọn cutover date. Với mỗi ví đối chiếu số dư sổ R03.1 với ngân hàng. Nếu đã dùng số dư hiện tại, không nhập lại lương/chi/nợ đã nằm trong đó. Với bank B, xác nhận riêng tiền của B và tiền chung thực tế tại thời điểm cutover. Phân bổ cash chung theo bucket; tổng phải bằng tiền chung thực tế; không tạo tiền từ mục tiêu hay reserved_amount R03.
3. Liệt kê khoản góp đang chuyển, khoản ứng hộ chưa trả, hóa đơn kỳ sau, nợ gốc; không tự suy luận từ transaction cũ. Không biến tiền trả nợ/hoàn/góp thành thu chi. Nếu cần lịch sử tháng, backfill từ số dư đầu kỳ đã đối soát; nếu không, lưu lịch sử R03 read-only và bắt đầu từ snapshot.
4. Dùng migration dry-run/đối soát theo dữ liệu giả trước, chỉ ghi production bằng script được duyệt, có backup + rollback, idempotent, chạy sau khi rules/backend thật pass. R03.1 tiếp tục hoạt động cho đến khi cutover có chủ đích.
