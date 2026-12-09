import { loadConfig } from "./lib/config.js";
import { createDataSource } from "./data/index.js";
import { parseHash } from "./router.js";
import { routes, defaultRoute } from "./routes.js";
import { esc } from "./lib/html.js";

const appEl = document.getElementById("app");
const navEl = document.getElementById("nav");
let seq = 0; // chống chạy chồng khi chuyển trang nhanh

function renderNav(activeKey) {
  navEl.innerHTML = Object.entries(routes)
    .map(([key, r]) =>
      `<a href="#/${key}" class="${r.todo ? "todo" : ""}"${key === activeKey ? ' aria-current="page"' : ""}>${esc(r.label)}</a>`)
    .join("");
}

async function navigate(ctx) {
  const mine = ++seq;
  const { key, params } = parseHash(defaultRoute);
  renderNav(key);
  const route = routes[key];
  if (!route) {
    appEl.innerHTML = `<p>Không tìm thấy trang "${esc(key)}". <a href="#/${defaultRoute}">Về trang chính</a></p>`;
    return;
  }
  appEl.textContent = "Đang tải…";
  try {
    const page = await route.load();
    if (mine !== seq) return;
    appEl.replaceChildren();
    await page.render({ el: appEl, params, route: { key, ...route }, ...ctx });
  } catch (err) {
    if (mine !== seq) return;
    console.error(err);
    appEl.innerHTML = `<p class="error">Có lỗi khi tải trang: ${esc(err.message)}</p>`;
  }
}

async function main() {
  try {
    const config = await loadConfig();
    const data = await createDataSource(config);
    const ctx = { config, data };
    window.addEventListener("hashchange", () => navigate(ctx));
    await navigate(ctx);
  } catch (err) {
    console.error(err);
    appEl.innerHTML = `<p class="error">Không khởi động được: ${esc(err.message)}</p>`;
  }
}
main();
