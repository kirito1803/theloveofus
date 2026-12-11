# Finance Live Pilot R03
Ngày: 2026-12-11. Input: R01 HEAD 403e168 hoặc R02 patch đã áp dụng. Output: source, rules, tests. Apply dry-run mặc định; không seed dữ liệu thật, không deploy. verify-rules.mjs chỉ chạy trên Firestore Emulator project demo-finance-live; clearFirestore xóa dữ liệu của project test này để tạo fixture, không chạy trên project đang sử dụng. Dùng npm test cho unit tests. Xem README của ZIP về trình tự kiểm thử và deployment. Chưa chạy integration trong môi trường tạo patch.


## Finance R03.1 — Live CRUD (2026-12-11)

Cloud live mặc định trong browser; localhost ?finance=mock giữ mock; ?backend=emulator giữ R01, thêm &finance=live cho live sandbox. Không seed, không reset Cloud, không fallback. deleteTransaction(id) chỉ người tạo; Firestore transaction đảo delta của số dư và xóa giao dịch gốc cùng projection nếu có. Nếu xóa thu nhập dẫn đến số dư âm, từ chối toàn bộ. last_entry là ID lần biến động gần nhất (có thể trỏ tới giao dịch đã xóa), không dùng làm khóa ngoại. Không đổi số dư đầu kỳ, không sửa giao dịch hoặc xóa tài khoản/quỹ/hóa đơn. Xóa vĩnh viễn; xác nhận trước khi xóa. Hóa đơn đánh dấu đã trả độc lập, xóa giao dịch không bỏ dấu đã trả. Chưa backup tự động; chỉ deploy sau khi kiểm thử rules cô lập và kiểm tra rules Cloud hiện có.
