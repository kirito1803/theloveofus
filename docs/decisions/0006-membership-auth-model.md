# 0006. Xác thực bằng members/{uid}, không whitelist UID trong rules
Trạng thái: Chấp nhận
Ngày: 2026-12-11

## Bối cảnh
Tài liệu cũ nói rules "chỉ cho đúng 2 UID" và `.env.example` có `ALLOWED_FIREBASE_UIDS`. Code thực tế (`auth-entry.js`, `firestore.local.rules`) dùng document `members/{uid}` với `active == true`. Repo public nên không muốn ghi UID thật vào file rules. Ngoài ra `browserSessionPersistence` buộc đăng nhập lại mỗi lần mở trình duyệt, không hợp với ứng dụng dùng hằng ngày.

## Quyết định
- Quyền truy cập = tồn tại `members/{uid}` với `active == true`, do quản trị viên tạo bằng console hoặc Admin SDK. Client không được ghi `members`.
- `firebase/firestore.rules` dùng `isMember()` cho mọi collection; collection chưa khai báo bị từ chối mặc định. Chỉ còn một file rules (bỏ `firestore.local.rules`); emulator dùng chung file này.
- Client luôn đọc `members/{uid}` từ server (`getDocFromServer`) trước khi mở ứng dụng.
- Persistence là `browserLocalPersistence`. Đăng xuất chủ động và `members.active = false` vẫn cắt quyền.
- Worker xác thực bằng Firebase ID token rồi kiểm tra cùng `members/{uid}`; `ALLOWED_FIREBASE_UIDS` bỏ. `ALLOWED_TELEGRAM_USER_IDS` giữ nguyên.
- Firebase web config là công khai; bảo vệ bằng giới hạn HTTP referrer của API key, tắt đăng ký tự do trong Auth và rules. Config nằm ở `web/src/lib/firebase-config.js` (thay thế chi tiết "lấy từ `web/env.js`" của ADR 0005).

## Hệ quả
- Phải tạo `members/{uid}` thủ công cho hai tài khoản sau khi tạo user.
- Mất thiết bị: đặt `active = false` hoặc xóa user trong Auth.
- Cần bộ test rules (`npm run test:rules`).
