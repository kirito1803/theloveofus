// Điểm DUY NHẤT đọc/ghi/áp theme vào trang. Dùng chung cho màn đăng nhập (auth-entry.js)
// và bộ chọn màu (components/theme-picker.js). Không đặt logic màu ở nơi khác.
import { DEFAULT_THEME, normalizeTheme, generatePalette } from "./theme-engine.js";

export const THEME_STORAGE_KEY = "theloveofus.theme.v1";

export function loadTheme() {
  try {
    return normalizeTheme(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY)));
  } catch {
    return { ...DEFAULT_THEME }; // storage bị chặn hoặc dữ liệu hỏng
  }
}

/** Trả về true nếu lưu được. */
export function saveTheme(settings) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(settings, systemDark = systemPrefersDark()) {
  const { mode, tokens } = generatePalette(settings, systemDark);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(tokens)) root.style.setProperty(key, value);
  root.style.colorScheme = mode;
  root.dataset.theme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tokens["--bg-app"]);
  return { mode, tokens };
}
