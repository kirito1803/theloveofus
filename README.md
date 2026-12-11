# TheLoveOfUs

Website riêng cho một cặp đôi: nhật ký, lịch, tài chính, chat, thú cưng, bản đồ khoảng cách, đếm ngày và checklist. Có tích hợp AI và Telegram bot để nhập liệu nhanh.

> Trạng thái: **Phase 0/1** (khung web, đăng nhập, theme, Finance chạy bằng dữ liệu giả). Xem [docs/roadmap.md](docs/roadmap.md).

## Kiến trúc thu gọn

```
Web tĩnh (GitHub Pages / Cloudflare Pages)
  ├─ Firebase Auth + Firestore   (chỉ lưu text, client đọc/ghi trực tiếp, bảo vệ bằng rules)
  └─ Cloudflare Worker           (API, Telegram webhook, gọi AI, cấp link ảnh)
        ├─ Cloudflare R2         (ảnh)
        ├─ Claude API            (đọc hóa đơn, hoàn thiện diary, sinh invitation)
        └─ Drive cá nhân         (backup export CSV/JSON định kỳ)
```

Chi tiết: [docs/architecture.md](docs/architecture.md). Các quyết định lớn: [docs/decisions/](docs/decisions/).

## Các trang

| Trang | Mô tả ngắn | Ưu tiên | Spec |
|---|---|---|---|
| Finance | Số dư, chia quỹ, hóa đơn dự tính, nhập chi tiêu qua Telegram, thống kê | 1 (quan trọng nhất) | [finance](docs/features/finance.md) |
| Calendar | Anniversary, date đã pin, invitation | 2 | [calendar](docs/features/calendar.md) |
| Counting | Số ngày bên nhau, các mốc | 2 | [counting](docs/features/counting.md) |
| Checklist | Mục tiêu trong năm, danh sách mua sắm | 2 | [checklist](docs/features/checklist.md) |
| Diary | Nhật ký, AI hoàn thiện, ảnh từ Telegram | 3 | [diary](docs/features/diary.md) |
| Chat | Nhắn tin, thông báo, hiệu ứng | 4 | [chat](docs/features/chat.md) |
| Pet | Thú cưng đôi, tương tác hiển thị cho đối phương | 5 | [pet](docs/features/pet.md) |
| Map | Khoảng cách tương đối của hai người | 5 | [map](docs/features/map.md) |

## Cấu trúc thư mục

```
docs/      tài liệu: brainstorm, kiến trúc, roadmap, data model, ADR, spec từng trang, hướng dẫn cho AI
config/    tham số ứng dụng (commit được) + schema + mặc định setting người dùng
web/       frontend tĩnh
worker/    Cloudflare Worker
firebase/  rules và indexes của Firestore
scripts/   script dùng lâu dài (setup, deploy, seed)
trace/     nhật ký các script AI/người chạy để thao tác artifact
```

## Chạy thử (sẽ bổ sung khi có code)

1. Sao chép `.env.example` thành `.env` (local) và điền giá trị thật. **Không commit `.env`.**
2. Tạo project Firebase (Spark), bật Auth, Firestore, rồi deploy `firebase/firestore.rules`, tạo hai tài khoản và document `members/{uid}` với `active: true` (ADR 0006).
3. Tạo Worker, đặt secrets qua `wrangler secret put` (xem `.env.example` để biết tên).
4. Tạo bucket R2.
5. Tạo Telegram bot qua BotFather, đặt webhook trỏ về Worker.

## Chạy web local

```
npm run dev          # đồng bộ config rồi serve web/ ở http://localhost:5173 (cần Node)
npm test             # kiểm thử logic và hợp đồng dữ liệu
npm run test:rules   # kiểm thử Firestore rules (cần emulator)
```

Không có Node: chạy `Copy-Item config web\config -Recurse -Force` (PowerShell) rồi `python -m http.server 5173 -d web`.
Hiện web chạy bằng dữ liệu giả (`web/env.js`: `dataSource: "mock"`). Xem [docs/frontend-contract.md](docs/frontend-contract.md).

## Cấu hình

Tham số kỹ thuật nằm ở [config/app.config.json](config/app.config.json), giải thích ở [config/README.md](config/README.md). Setting riêng từng người nằm ở Firestore `settings/{uid}`, mặc định ở [config/user.defaults.json](config/user.defaults.json).

## Làm việc với AI

Đọc [AGENTS.md](AGENTS.md) trước. Các hướng dẫn theo loại việc nằm ở [docs/ai-guides/](docs/ai-guides/).

## Bảo mật (quan trọng)

- Nếu dùng GitHub Pages gói free thì **repo phải public**. Không đưa vào repo: secret, token, ID cá nhân, ảnh, nội dung diary, số liệu tài chính thật.
- An toàn dữ liệu dựa vào Firebase Auth và Firestore rules chỉ cho đúng hai tài khoản, không dựa vào việc giấu config web.
- Secret chỉ nằm ở Cloudflare Worker.
