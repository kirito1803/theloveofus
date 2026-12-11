import { DEFAULT_THEME, normalizeTheme } from '../lib/theme-engine.js';
import { loadTheme, saveTheme, applyTheme } from '../lib/theme-apply.js';

export function initTheme() {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let settings = loadTheme();

  const apply = () => applyTheme(settings, system.matches);
  apply();
  system.addEventListener('change', () => { if (settings.mode === 'system') apply(); });

  const header = document.querySelector('.workspace__header');
  if (!header || document.getElementById('theme-picker')) return;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ui-btn ui-btn--outline theme-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.innerHTML = '<span class="theme-dot" aria-hidden="true"></span><span>Our Colors</span>';
  header.append(trigger);

  const dialog = document.createElement('dialog');
  dialog.id = 'theme-picker';
  dialog.className = 'theme-dialog';
  dialog.setAttribute('aria-labelledby', 'theme-title');
  dialog.innerHTML = `
    <div class="u-between">
      <div><div class="eyebrow">OUR COLORS</div><h2 id="theme-title">Màu của chúng mình</h2></div>
      <button type="button" class="ui-btn ui-btn--ghost ui-btn--icon" data-close aria-label="Đóng">✕</button>
    </div>
    <div class="theme-preview" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
    <div class="form-field">
      <label class="form-label" for="theme-hue">Sắc màu <output id="hue-value"></output></label>
      <input id="theme-hue" type="range" min="0" max="359" step="1">
    </div>
    <div class="form-field">
      <label class="form-label" for="theme-chroma">Độ rực <output id="chroma-value"></output></label>
      <input id="theme-chroma" type="range" min="0" max="0.20" step="0.005">
    </div>
    <div class="theme-presets" aria-label="Bảng màu mẫu">
      <button type="button" class="ui-btn ui-btn--outline" data-hue="150">Forest</button>
      <button type="button" class="ui-btn ui-btn--outline" data-hue="195">Ocean</button>
      <button type="button" class="ui-btn ui-btn--outline" data-hue="305">Lavender</button>
      <button type="button" class="ui-btn ui-btn--outline" data-hue="355">Rose</button>
    </div>
    <label class="form-field">Phối màu
      <select id="theme-harmony" class="form-control">
        <option value="complementary">Bổ túc · 180°</option>
        <option value="analogous">Tương đồng · 30°</option>
        <option value="split">Bổ túc phân tách · ±150°</option>
        <option value="monochromatic">Đơn sắc</option>
      </select>
    </label>
    <label class="form-field">Độ sáng
      <select id="theme-mode" class="form-control">
        <option value="light">Light</option><option value="dark">Dark</option><option value="system">Theo hệ thống</option>
      </select>
    </label>
    <p class="form-hint" id="theme-status" role="status">Lưu trên trình duyệt này.</p>
    <div class="u-between">
      <button type="button" class="ui-btn ui-btn--outline" data-reset>Mặc định</button>
      <button type="button" class="ui-btn ui-btn--primary" data-close>Xong</button>
    </div>`;
  document.body.append(dialog);

  const get = id => dialog.querySelector('#' + id);
  const hue = get('theme-hue'), chroma = get('theme-chroma');
  const harmony = get('theme-harmony'), mode = get('theme-mode');
  function sync() {
    hue.value = settings.hue; chroma.value = settings.chroma;
    harmony.value = settings.harmony; mode.value = settings.mode;
    get('hue-value').textContent = Math.round(settings.hue) + '°';
    get('chroma-value').textContent = Math.round(settings.chroma / .20 * 100) + '%';
  }
  function update(next) {
    settings = normalizeTheme(next);
    apply(); sync();
    get('theme-status').textContent = saveTheme(settings)
      ? 'Đã lưu trên trình duyệt này.'
      : 'Không lưu được; theme chỉ áp dụng cho phiên này.';
  }
  const read = () => update({ hue: Number(hue.value), chroma: Number(chroma.value), harmony: harmony.value, mode: mode.value });
  hue.addEventListener('input', read);
  chroma.addEventListener('input', read);
  harmony.addEventListener('change', read);
  mode.addEventListener('change', read);
  dialog.querySelectorAll('[data-hue]').forEach(btn => btn.addEventListener('click', () => update({ ...settings, hue: Number(btn.dataset.hue) })));
  dialog.querySelector('[data-reset]').addEventListener('click', () => update(DEFAULT_THEME));
  dialog.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', () => dialog.close()));
  trigger.addEventListener('click', () => { sync(); dialog.showModal(); });
  sync();
}
