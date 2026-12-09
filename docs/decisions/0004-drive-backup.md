# 0004. Dùng drive cá nhân làm nơi backup export
Trạng thái: Chấp nhận (chờ xác định loại drive)
Ngày: 2026-12-08

## Bối cảnh
Firestore Spark không có backup tự động đáng tin cậy. Dữ liệu chi tiêu thuần text rất nhỏ, drive cá nhân 5 GB là quá đủ.

## Quyết định
Không dùng drive làm database sống. Cron của Worker hằng tháng xuất giao dịch, quỹ, hóa đơn ra CSV và JSON rồi đẩy lên drive.

## Hệ quả
- Cần xác định loại drive (Google Drive, OneDrive, khác) để chọn cách xác thực từ Worker.
- File export chứa dữ liệu cá nhân: không commit vào repo, `*.csv` đã nằm trong `.gitignore`.
