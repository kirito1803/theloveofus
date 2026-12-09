# AGENTS.md

Luật làm việc cho AI (và cho người) khi sửa repo này. Nếu dùng Claude Code, có thể sao chép nội dung này thành `CLAUDE.md`.

## Dự án

TheLoveOfUs: web riêng cho hai người. Stack:
- Web tĩnh (HTML/JS, host trên GitHub Pages hoặc Cloudflare Pages)
- Firebase Spark: Auth + Firestore, **chỉ lưu text**
- Cloudflare Worker: API, Telegram bot, gọi AI
- Cloudflare R2: ảnh
- Drive cá nhân: backup export định kỳ

## Đọc trước khi làm

1. `docs/architecture.md` và `docs/data-model.md`
2. `docs/features/<trang đang làm>.md`
3. `docs/decisions/` (không đảo ngược quyết định khi chưa hỏi)
4. `docs/ai-guides/<loại việc>.md` nếu có

## Luật cứng

- Không commit secret, token, ID cá nhân, ảnh, nội dung diary hay số liệu tài chính thật. Repo có thể public.
- Mọi con số kỹ thuật (kích thước ảnh, TTL, ngưỡng, chu kỳ) lấy từ `config/`, không hard-code trong code.
- Tiền là **số nguyên VND**. Không dùng float.
- Hóa đơn từ Telegram luôn qua bước người dùng xác nhận trước khi ghi vào Firestore.
- Ảnh hóa đơn không lưu lâu dài (xem ADR 0003).
- Firestore chỉ lưu text. Ảnh nằm ở R2, document chỉ giữ key và metadata (ADR 0001).
- Không đổi schema Firestore hoặc security rules mà không cập nhật `docs/data-model.md` và `firebase/firestore.rules`.
- HTML do AI sinh (invitation) chỉ render trong iframe sandbox, không cho chạy script.
- Chỉ lưu khoảng cách và tọa độ đã làm tròn ở trang Map, không lưu tọa độ chính xác.
- API key, bot token chỉ dùng ở Worker, không bao giờ đưa vào code phía web.

## Quy trình

- Trước khi code một tính năng: nêu kế hoạch ngắn và liệt kê file sẽ đụng.
- Quyết định kiến trúc mới: thêm một ADR vào `docs/decisions/` (đánh số tiếp theo).
- Thêm tham số cấu hình: làm theo `docs/ai-guides/add-config-param.md`.
- Script thao tác artifact hoặc dữ liệu: đặt trong `trace/` theo `trace/README.md`, mặc định dry-run.
- Cuối mỗi việc: cập nhật `docs/roadmap.md`.

## Phong cách

- Tài liệu: tiếng Việt. Tên biến, hàm, commit message: tiếng Anh.
- Ưu tiên giải pháp đơn giản nhất chạy được. Dự án chỉ có 2 người dùng, không thiết kế cho scale.
- Mỗi trang có phiên bản "chỉ cần chạy được" trước khi làm đẹp.
