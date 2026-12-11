// Dữ liệu GIẢ để làm visual. Không chứa thông tin thật. Mọi thay đổi chỉ nằm trong bộ nhớ.
import { assertVND } from "../lib/money.js";
import { summarize } from "../lib/finance-calc.js";
import { todayISO } from "../lib/date.js";
import { createFinancePreview } from "./finance-preview-r02.js";

const pad = (n) => String(n).padStart(2, "0");

export function createMockDataSource(now, dateISO = now ? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` : todayISO()) {
  const month = dateISO.slice(0, 7);
  const ymd = (d) => `${month}-${pad(Math.min(d, Number(dateISO.slice(8))))}`;

  const accounts = [
    { id: "a1", name: "Ví tiền mặt", balance: 1_500_000, kind: "cash" },
    { id: "a2", name: "Tài khoản ngân hàng", balance: 18_200_000, kind: "bank" },
  ];
  const funds = [
    { id: "f1", name: "Hóa đơn", kind: "bill", reserved_amount: 5_520_000 },
    { id: "f2", name: "Hẹn hò", kind: "date", reserved_amount: 1_000_000 },
    { id: "f3", name: "Du lịch (minh họa)", kind: "saving", reserved_amount: 3_000_000 },
  ];
  const bills = [
    { id: "b1", name: "Tiền nhà", amount: 4_500_000, recurrence: "monthly", due_day: 5, paid_months: [month] },
    { id: "b2", name: "Điện nước", amount: 800_000, recurrence: "monthly", due_day: 15, paid_months: [] },
    { id: "b3", name: "Internet", amount: 220_000, recurrence: "monthly", due_day: 20, paid_months: [] },
  ];
  const transactions = [
    { id: "t1", amount: 45_000, type: "expense", category: "coffee", merchant: "Quán cà phê", date: ymd(1), month, paid_by: "u1", source: "telegram_text" },
    { id: "t2", amount: 320_000, type: "expense", category: "groceries", merchant: "Siêu thị", date: ymd(2), month, paid_by: "u2", source: "telegram_receipt" },
    { id: "t3", amount: 180_000, type: "expense", category: "date", merchant: "Nhà hàng", date: ymd(3), month, paid_by: "u1", source: "web" },
    { id: "t4", amount: 82_000, type: "expense", category: "transport", merchant: "Xe công nghệ", date: ymd(3), month, paid_by: "u2", source: "telegram_text" },
    { id: "t5", amount: 15_000_000, type: "income", category: "salary", date: ymd(1), month, paid_by: "u1", source: "web" },
  ];

  const clone = (x) => structuredClone(x);
  let preview;
  return {
    getFinancePreview() { return preview ??= createFinancePreview({accounts, funds, bills, transactions}); },
    mode: "mock",
    async listAccounts() { return clone(accounts); },
    async listFunds() { return clone(funds); },
    async listBills() { return clone(bills); },
    async listTransactions({ month: mo }) { return clone(transactions.filter((t) => t.month === mo)); },
    async getMonthlySummary(mo) { return summarize(transactions.filter((t) => t.month === mo)); },
    async addTransaction(tx) {
      assertVND(tx.amount);
      const saved = { ...tx, id: `t${transactions.length + 1}`, month: tx.date.slice(0, 7) };
      transactions.push(saved);
      return clone(saved);
    },
  };
}
