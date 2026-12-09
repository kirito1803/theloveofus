# 0005. Frontend tĩnh không phụ thuộc host, chốt host cuối sau
Trạng thái: Chấp nhận (host cuối: mở)
Ngày: 2026-12-09

## Bối cảnh
Yêu cầu: miễn phí lâu dài, chỉ 2 người dùng, dữ liệu giữ tối thiểu 2 năm. Các host khả dĩ (GitHub Pages, Cloudflare, Firebase Hosting) khác nhau ở SPA fallback, đường dẫn con, CORS và giới hạn. Chưa cần chọn ngay nếu frontend không dính vào đặc thù của host nào.

## Quyết định
- Frontend là **file tĩnh thuần** (không SSR, không dùng tính năng riêng của host), chạy được ở mọi host.
- **Hash routing** (`#/finance`), đường dẫn **tương đối**, endpoint và Firebase config lấy từ `web/env.js`, tham số từ `config/` (được `scripts/sync-config.mjs` chép vào `web/config/`).
- Mọi trang chỉ truy cập dữ liệu qua **hợp đồng** `web/src/data/contract.js`, có hai bản cài đặt: `mock` và `firestore`.
- Đăng nhập dùng Firebase Auth email/mật khẩu (tránh `signInWithRedirect` khi site không nằm trên domain Firebase).
- Giai đoạn visual deploy lên GitHub Pages (repo public). Host cuối chốt khi Worker chạy: ưu tiên Cloudflare (Worker phục vụ cả web và `/api/*` cùng origin, không cần CORS), hoặc Firebase Hosting, hoặc giữ GitHub Pages.

## Hệ quả
- Đổi host chỉ là đổi script deploy và danh sách authorized domains của Firebase Auth.
- Cần giữ kỷ luật: không import Firebase/fetch trong trang, không hard-code tham số.
- Dữ liệu luôn có bản export mở (JSON/CSV), kết hợp frontend tĩnh để thoát khỏi nhà cung cấp nếu gói free thay đổi.
