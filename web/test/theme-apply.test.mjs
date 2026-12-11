import test from "node:test";
import assert from "node:assert/strict";

// Giả lập môi trường trình duyệt tối thiểu.
function fakeBrowser({ stored, throwOnRead = false, throwOnWrite = false } = {}) {
  const style = {}, meta = {};
  globalThis.localStorage = {
    getItem() { if (throwOnRead) throw new Error("blocked"); return stored ?? null; },
    setItem(k, v) { if (throwOnWrite) throw new Error("blocked"); stored = v; },
  };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = {
    documentElement: { style: { setProperty: (k, v) => { style[k] = v; } }, dataset: {} },
    querySelector: () => ({ setAttribute: (k, v) => { meta[k] = v; } }),
  };
  return { style, meta, get stored() { return stored; } };
}

const { loadTheme, saveTheme, applyTheme, THEME_STORAGE_KEY } = await import("../src/lib/theme-apply.js");

test("loadTheme: mặc định khi storage trống, bị chặn hoặc dữ liệu hỏng", () => {
  fakeBrowser();
  assert.equal(loadTheme().hue, 150);
  fakeBrowser({ throwOnRead: true });
  assert.equal(loadTheme().hue, 150);
  fakeBrowser({ stored: "{khong phai json" });
  assert.equal(loadTheme().hue, 150);
});

test("saveTheme/loadTheme khứ hồi và báo false khi storage bị chặn", () => {
  const env = fakeBrowser();
  assert.equal(saveTheme({ hue: 200, chroma: 0.1, harmony: "split", mode: "dark" }), true);
  assert.equal(loadTheme().hue, 200);
  assert.ok(env.stored.includes("200"));
  fakeBrowser({ throwOnWrite: true });
  assert.equal(saveTheme({ hue: 1 }), false);
});

test("applyTheme ghi token, color-scheme và theme-color", () => {
  const env = fakeBrowser();
  const { mode } = applyTheme(loadTheme(), false);
  assert.equal(mode, "light");
  assert.match(env.style["--primary"], /^#[0-9a-f]{6}$/);
  assert.equal(env.meta.content, env.style["--bg-app"]);
  assert.equal(globalThis.document.documentElement.dataset.theme, "light");
  assert.equal(THEME_STORAGE_KEY, "theloveofus.theme.v1");
});
