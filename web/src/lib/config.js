// Điểm đọc cấu hình DUY NHẤT của web. Không đọc file config ở chỗ khác, không hard-code tham số.
// File JSON được scripts/sync-config.mjs chép vào web/config/ (relative path => chạy ở mọi host/đường dẫn con).
let cache;

async function getJson(relPath) {
  const res = await fetch(new URL(relPath, document.baseURI));
  if (!res.ok) throw new Error(`Không tải được ${relPath} (${res.status}). Đã chạy "npm run sync-config" chưa?`);
  return res.json();
}

export async function loadConfig() {
  if (cache) return cache;
  const [app, categories, userDefaults] = await Promise.all([
    getJson("./config/app.config.json"),
    getJson("./config/categories.json"),
    getJson("./config/user.defaults.json"),
  ]);
  cache = { app, categories, userDefaults, env: window.ENV ?? {} };
  return cache;
}
