// Đăng ký trang. Trang chưa làm trỏ về pages/todo.js. Làm xong thì đổi load() và bỏ cờ todo.
const todo = () => import("./pages/todo.js");

export const defaultRoute = "finance";
export const routes = {
  finance:   { label: "Tài chính", load: () => import("./pages/finance.js") },
  calendar:  { label: "Lịch",      load: todo, todo: true },
  counting:  { label: "Đếm ngày",  load: todo, todo: true },
  checklist: { label: "Checklist", load: todo, todo: true },
  diary:     { label: "Nhật ký",   load: todo, todo: true },
  chat:      { label: "Chat",      load: todo, todo: true },
  pet:       { label: "Thú cưng",  load: todo, todo: true },
  map:       { label: "Bản đồ",    load: todo, todo: true },
};
