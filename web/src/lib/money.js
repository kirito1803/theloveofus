// Tiền là SỐ NGUYÊN VND. Không dùng float.
export function assertVND(n) {
  if (!Number.isInteger(n)) throw new TypeError(`VND amount must be an integer, got ${n}`);
  return n;
}
export function formatVND(n) {
  assertVND(n);
  return new Intl.NumberFormat("vi-VN").format(n) + " ₫";
}
