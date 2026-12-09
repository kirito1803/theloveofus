// Ngày thuần dùng chuỗi YYYY-MM-DD; tháng dùng YYYY-MM.
export function todayISO(timeZone = "Asia/Ho_Chi_Minh") {
  // locale sv-SE cho định dạng YYYY-MM-DD
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
}
export function monthOf(iso) {
  return iso.slice(0, 7);
}
