// Lát cắt dọc đầu tiên: chỉ đọc qua `data` (hợp đồng), cấu hình qua `config`.
import { esc } from "../lib/html.js";
import { formatVND } from "../lib/money.js";
import { todayISO, monthOf } from "../lib/date.js";
import { spendable } from "../lib/finance-calc.js";

export async function render({ el, config, data }) {
  const today = todayISO(config.userDefaults.timezone);
  const month = monthOf(today);
  const windowDays = config.app.finance.upcoming_bill_window_days;

  const [accounts, bills, funds, summary] = await Promise.all([
    data.listAccounts(),
    data.listBills(),
    data.listFunds(),
    data.getMonthlySummary(month),
  ]);
  const s = spendable(accounts, bills, today, windowDays);
  const label = new Map(config.categories.expense.map((c) => [c.id, `${c.icon} ${c.label}`]));

  const byCategory = Object.entries(summary.by_category)
    .sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => `<tr><td>${esc(label.get(id) ?? id)}</td><td class="num">${formatVND(amount)}</td></tr>`)
    .join("");
  const upcoming = s.upcoming
    .map((u) => `<tr><td>${esc(u.bill.name)} ${u.overdue ? '<span class="tag">quá hạn</span>' : ""}</td>
      <td>${esc(u.dueDate)}</td><td class="num">${formatVND(u.bill.amount)}</td></tr>`)
    .join("");
  const fundRows = funds
    .map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${formatVND(f.reserved_amount)}</td></tr>`)
    .join("");

  el.innerHTML = `
    <h1>Tài chính · ${esc(month)}</h1>
    <section class="grid">
      <div class="card"><div class="label">Tiền thực sự tiêu được</div>
        <div class="value ${s.spendable >= 0 ? "good" : "bad"}">${formatVND(s.spendable)}</div>
        <div class="muted">= tổng số dư − giữ cho hóa đơn ${windowDays} ngày tới</div></div>
      <div class="card"><div class="label">Tổng số dư</div><div class="value">${formatVND(s.total)}</div></div>
      <div class="card"><div class="label">Giữ cho hóa đơn</div><div class="value">${formatVND(s.reserved)}</div></div>
      <div class="card"><div class="label">Chi tháng này</div><div class="value">${formatVND(summary.total_expense)}</div></div>
    </section>
    <h2>Hóa đơn sắp tới</h2>
    <table><tbody>${upcoming || '<tr><td class="muted">Không có hóa đơn trong cửa sổ này</td></tr>'}</tbody></table>
    <h2>Chi theo danh mục</h2>
    <table><tbody>${byCategory || '<tr><td class="muted">Chưa có chi tiêu</td></tr>'}</tbody></table>
    <h2>Quỹ</h2>
    <table><tbody>${fundRows}</tbody></table>
    <p class="muted">Dữ liệu: ${esc(config.env.dataSource ?? "mock")}</p>`;
}
