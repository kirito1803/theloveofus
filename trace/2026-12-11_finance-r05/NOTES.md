# R05 local gateway
- Mục đích: pilot với Firebase thật, kiểm tra quyền và nghiệp vụ tại server.
- Input: R04 source, local roster, Firebase auth token, command UI.
- Output: state + receipt trong namespace R05, không sửa R03/R04.
- Apply: `node apply.mjs .` dry-run mặc định, `--apply` ghi source. Server cần cờ `--emulator` hoặc `--cloud`, không ghi lúc startup.
- Không chạy trên Firebase Cloud của người dùng tại thời điểm tạo patch. Chạy test local trước khi dùng.
