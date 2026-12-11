# Đổi schema hoặc security rules Firestore

1. Cập nhật `docs/data-model.md` trước (collection, field, kiểu, ý nghĩa).
2. Cập nhật `firebase/firestore.rules` (chỉ thành viên `members`, ADR 0006; từ chối mặc định).
3. Thêm chỉ mục cần thiết vào `firebase/firestore.indexes.json`.
4. Đường dẫn Firestore luân phiên collection/document; không lồng sai quy tắc.
5. Nhớ chi phí đọc: thống kê dùng document tổng hợp, không quét nhiều document.
6. Thay đổi phá vỡ dữ liệu cũ: viết script migrate trong `trace/` (dry-run mặc định) và thêm ADR nếu là quyết định lớn.
7. Thêm ca test vào `firebase/rules-test/rules.spec.mjs`, chạy `npm run test:rules` trước khi deploy.
