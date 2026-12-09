// Mọi chuỗi động chèn vào innerHTML phải đi qua esc() (diary, tên merchant, tin nhắn...).
const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => MAP[c]);
}
