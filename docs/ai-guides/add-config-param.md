# Thêm tham số cấu hình

1. Thêm giá trị mặc định vào `config/app.config.json` (hoặc `config/user.defaults.json` nếu là setting từng người).
2. Cập nhật `config/app.config.schema.json` (kiểu, min/max, mô tả).
3. Ghi giải thích và đơn vị vào `config/README.md`.
4. Đọc qua `lib/config.js` ở web hoặc worker, không đọc file trực tiếp ở chỗ khác.
5. Không đưa vào config bất cứ thứ gì là secret hoặc thông tin cá nhân.
6. Kiểm tra: schema validate pass, giá trị cũ vẫn hợp lệ.
