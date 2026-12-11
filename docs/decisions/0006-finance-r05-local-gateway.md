# ADR 0006 — Gateway R05 trên localhost

Trạng thái: đề xuất cho pilot, chưa thay thế ADR Worker production.

R04 có pure transition đầy đủ nhưng rules sandbox không bảo vệ được từng phép biến động tài chính. Không đưa các rules đó lên Cloud. R05 chạy pure model trong gateway Node local đáng tin cậy, xác minh token Firebase + hai UID + membership, commit transaction bằng Admin SDK. Tất cả quyền trực tiếp vào namespace R05 bị từ chối. Quyền service account chỉ ở máy gateway, không nằm trong web/repo. Cần backend triển khai an toàn riêng để hỗ trợ hai thiết bị từ xa. State tổng hợp chỉ dùng pilot ngắn hạn, có ngưỡng byte; không coi đây là schema production hoặc giải pháp archive. R03.1 giữ nguyên, cutover thủ công có đối soát. Không deploy tự động.
