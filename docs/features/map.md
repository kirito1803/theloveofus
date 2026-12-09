# Map

- Lưu **khoảng cách tương đối**, không theo dõi vị trí chính xác.
- Client lấy `navigator.geolocation`, làm tròn tọa độ theo `config.map.round_to_km`, gửi lên; khoảng cách tính bằng công thức Haversine và lưu ở `distance/current`.
- Hiển thị: hai chấm trên một đường thẳng kèm "cách nhau X km"; bản đồ thật (Leaflet + OpenStreetMap) là tùy chọn.
- Giới hạn tần suất cập nhật theo `config.map.min_update_interval_min`.
- Geolocation trên web chỉ chạy khi trang mở. Muốn cập nhật nền thì dùng Telegram live location qua bot (làm sau).

## Tiêu chí xong (MVP)
- [ ] Cập nhật và hiển thị khoảng cách
- [ ] Tọa độ lưu đã làm tròn
