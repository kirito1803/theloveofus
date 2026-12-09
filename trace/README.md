# trace/

Nhật ký các script mà AI hoặc người đã chạy để thao tác lên artifact hoặc dữ liệu (sửa file hàng loạt, migrate Firestore, xử lý ảnh, sinh invitation...). Mục đích: lần sau biết script nào đã chạy, làm gì, và chạy lại thế nào.

## Cấu trúc

```
trace/
├─ README.md
├─ INDEX.md                         # bảng tổng hợp, thêm một dòng mỗi lần chạy
└─ YYYY-MM-DD_ten-ngan/
   ├─ run.<ext>                     # script
   ├─ NOTES.md                      # mục đích, input, output, cách chạy lại, kết quả
   └─ out/                          # sản phẩm tạm (đã gitignore)
```

## Luật

1. Script có header ghi: mục đích, input, output, tác dụng phụ.
2. **Mặc định dry-run.** Chỉ ghi thật khi có cờ `--apply`.
3. Idempotent khi có thể: chạy lại không nhân đôi dữ liệu.
4. Script đụng dữ liệu thật (Firestore, R2, Drive) phải ghi rõ collection hoặc prefix bị ảnh hưởng trong `INDEX.md`.
5. Không hard-code secret; đọc từ biến môi trường.
6. `out/` chứa dữ liệu cá nhân thì không commit (`trace/**/out/` đã nằm trong `.gitignore`).
7. Script dùng lặp lại nhiều lần thì chuyển lên `scripts/` và ghi chú trong `INDEX.md`.

## Mẫu NOTES.md

```
# <tên>
Ngày: YYYY-MM-DD   Ai chạy: <người | AI>
Mục đích:
Input:
Output:
Tác dụng phụ (dữ liệu bị ảnh hưởng):
Cách chạy lại: `<lệnh>` (dry-run), `<lệnh> --apply`
Kết quả / ghi chú:
```
