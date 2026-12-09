// Cài đặt công khai, KHÔNG phải secret. Tuyệt đối không đặt token hay API key ở đây.
// Firebase web config là công khai theo thiết kế (an toàn nhờ Auth + Firestore rules).
window.ENV = {
  dataSource: "mock",   // "mock" | "firestore"
  workerBaseUrl: "",    // "" = cùng origin (/api/...), hoặc "https://<ten>.workers.dev"
  firebase: null        // dán object Firebase web config vào đây khi sẵn sàng
};
