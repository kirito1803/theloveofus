// Finance R01: read-only preview via existing Data Contract.
import { esc } from "../lib/html.js";
import { formatVND } from "../lib/money.js";
import { todayISO, monthOf } from "../lib/date.js";
import { spendable } from "../lib/finance-calc.js";
import { renderFinanceLive } from "./finance-live.js";
import { renderFinanceR02 } from "./finance-r02.js";

const row = (left, right, sub = "") => `<div class="fin-row"><div>${left}${sub ? `<small>${sub}</small>` : ""}</div><strong>${right}</strong></div>`;
const empty = message => `<p class="fin-empty">${esc(message)}</p>`;
export async function render({ el, config, data }) {
  // Finance Live Pilot R03
  if (data.mode === "r04") {
    const { renderFinanceR04 } = await import("./finance-r04.js");
    return renderFinanceR04({el, config, data});
  }
  if (data.mode === "live") return renderFinanceLive({el, config, data});
  if (data.mode === "mock" && typeof data.getFinancePreview === "function") return renderFinanceR02({el, config, data});
  const today = todayISO(config.userDefaults.timezone);
  const month = monthOf(today);
  const windowDays = config.app.finance.upcoming_bill_window_days;
  const [accounts, bills, funds, summary, transactions] = await Promise.all([
    data.listAccounts(), data.listBills(), data.listFunds(), data.getMonthlySummary(month), data.listTransactions({month})
  ]);
  const s = spendable(accounts, bills, today, windowDays);
  const labels = new Map([...config.categories.expense, ...config.categories.income].map(c => [c.id, c.icon + " " + c.label]));
  const label = id => esc(labels.get(id) ?? id);
  const amount = formatVND;
  const categories = Object.entries(summary.by_category).sort((a,b) => b[1]-a[1]);
  const catRows = categories.map(([id,v]) => {
    const pct = summary.total_expense > 0 ? Math.max(0,Math.min(100, v / summary.total_expense * 100)) : 0;
    return `<div class="fin-category"><div>${label(id)}<strong>${amount(v)}</strong></div><div class="fin-track"><span style="width:${pct}%"></span></div></div>`;
  }).join("");
  const accountRows = accounts.map(a => row(esc(a.name), amount(a.balance), esc(({cash:"Tiền mặt",bank:"Ngân hàng",ewallet:"Ví điện tử"})[a.kind] ?? a.kind))).join("");
  const billRows = s.upcoming.map(u => row(esc(u.bill.name), amount(u.bill.amount), esc(u.dueDate) + (u.overdue ? ' · <span class="fin-overdue">Quá hạn</span>' : ""))).join("");
  const fundRows = funds.map(f => row(esc(f.name), amount(f.reserved_amount), esc(({bill:"Hóa đơn",date:"Hẹn hò",saving:"Tiết kiệm",spending:"Chi tiêu"})[f.kind] ?? f.kind))).join("");
  const sorted = [...transactions].sort((a,b) => b.date.localeCompare(a.date));
  const txHTML = (filter = "all") => sorted.filter(t => filter === "all" || t.type === filter).map(t => {
    const sign = t.type === "expense" ? "−" : t.type === "income" ? "+" : "";
    const cls = t.type === "expense" ? "fin-expense" : t.type === "income" ? "fin-income" : "";
    const person = ({u1:"Thành viên A",u2:"Thành viên B"})[t.paid_by] ?? "Thành viên";
    return `<div class="fin-row"><div>${esc(t.merchant || t.note || labels.get(t.category) || t.category)}<small>${label(t.category)} · ${esc(t.date)} · ${esc(person)}</small></div><strong class="${cls}">${sign}${amount(t.amount)}</strong></div>`;
  }).join("") || empty("Chưa có giao dịch");
  const mode = data.mode === "emulator" ? "Firestore Emulator" : "Mock trong bộ nhớ";
  const panel = (title, rows, fallback) => `<section class="fin-panel"><h2>${title}</h2>${rows || empty(fallback)}</section>`;
  el.innerHTML = `<div class="fin-page">
    <header class="fin-header"><div><p class="fin-kicker">OUR MONEY · ${esc(month)}</p><h1>Tài chính</h1><p>Những khoản nhỏ, những kế hoạch lớn.</p></div><span class="fin-mode">${mode} · Dữ liệu mẫu</span></header>
    <div class="fin-top">
      <section class="fin-hero"><p>Tiền thực sự tiêu được</p><div class="fin-value ${s.spendable < 0 ? "fin-expense" : ""}">${amount(s.spendable)}</div><small>Tổng số dư trừ hóa đơn trong ${windowDays} ngày tới</small><div class="fin-hero-detail"><div><small>Tổng số dư</small><strong>${amount(s.total)}</strong></div><div><small>Giữ cho hóa đơn</small><strong>${amount(s.reserved)}</strong></div></div></section>
      <div class="fin-stats">${panel("Thu tháng này", `<div class="fin-stat fin-income">${amount(summary.total_income)}</div>`, "")}${panel("Chi tháng này", `<div class="fin-stat fin-expense">${amount(summary.total_expense)}</div>`, "")}</div>
    </div>
    <div class="fin-grid">
      ${panel("Tài khoản", accountRows, "Chưa có tài khoản")}
      ${panel("Hóa đơn sắp tới", billRows, "Không có hóa đơn trong cửa sổ này")}
      ${panel("Chi theo danh mục", catRows, "Chưa có chi tiêu")}
      ${panel("Quỹ", fundRows, "Chưa có quỹ")}
    </div>
    <section class="fin-panel"><div class="fin-tx-header"><h2>Giao dịch tháng này</h2><div class="fin-filters" role="group" aria-label="Lọc giao dịch"><button type="button" data-fin-filter="all" aria-pressed="true">Tất cả</button><button type="button" data-fin-filter="expense" aria-pressed="false">Chi</button><button type="button" data-fin-filter="income" aria-pressed="false">Thu</button></div></div><div data-fin-transactions aria-live="polite">${txHTML()}</div></section>
    <p class="fin-note">Bản xem trước chỉ đọc · Không sử dụng số liệu tài chính thật · Quỹ tiết kiệm chỉ minh họa, chưa trừ khỏi spendable.</p>
  </div>`;
  // Existing render contract test uses a plain object, not a browser DOM.
  const buttons = el.querySelectorAll?.("[data-fin-filter]") ?? [];
  for (const button of buttons) button.addEventListener("click", () => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    el.querySelector("[data-fin-transactions]").innerHTML = txHTML(button.dataset.finFilter);
  });
}
