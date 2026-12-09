// Hash routing: #/ten-trang/tham-so... — chạy ở mọi host, không cần cấu hình fallback.
export function parseHash(defaultRoute) {
  const raw = location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean).map((p) => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  const [key = defaultRoute, ...params] = parts;
  return { key, params };
}
