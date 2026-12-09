import { esc } from "../lib/html.js";

export function render({ el, route }) {
  el.innerHTML = `<h1>${esc(route.label)}</h1>
    <p class="muted">Chưa làm. Xem docs/features/${esc(route.key)}.md</p>`;
}
