# Thêm một trang mới

1. Đọc `docs/features/<trang>.md`; nếu chưa có thì viết spec ngắn trước (mục tiêu, dữ liệu, tiêu chí xong).
2. Kiểm tra `docs/data-model.md`; nếu cần collection mới, làm theo `firestore-change.md`.
3. Tạo `web/src/pages/<tên>.js` export `render({ el, params, route, config, data })`; đăng ký trong `web/src/routes.js` (bỏ cờ `todo`). Chi tiết: `docs/frontend-contract.md`.
4. Mọi tham số lấy từ `web/src/lib/config.js`, không hard-code.
5. Truy cập dữ liệu **chỉ qua `data`** (hợp đồng `web/src/data/contract.js`); không import Firebase hay gọi `fetch` trong trang. Hàm mới: thêm vào `REQUIRED_METHODS`, cả `mock.js` và `firestore.js`, và `docs/data-model.md`.
6. Chuỗi động đưa vào `innerHTML` phải qua `esc()`. Nội dung do AI sinh (HTML) chỉ hiển thị trong iframe sandbox không có `allow-scripts`.
7. Giao diện: dùng được trên điện thoại trước, kiểm tra cả sáng và tối (theme engine).
8. Thêm test trong `web/test/` cho logic thuần.
9. Cập nhật trạng thái trong `docs/roadmap.md` và bảng trang trong `README.md`.
