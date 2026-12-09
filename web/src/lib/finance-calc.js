// Hàm thuần (không DOM, không I/O) cho Finance: dễ kiểm thử, dùng chung mock và dữ liệu thật.
// Quy ước: ngày là chuỗi YYYY-MM-DD, tính theo UTC để tránh lệch múi giờ; tiền là số nguyên VND.

const DAY = 86400000;
const parseISO = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const toISO = (date) => date.toISOString().slice(0, 10);
const addDays = (date, n) => new Date(date.getTime() + n * DAY);

function monthlyDue(year, monthIndex, day) {
  const first = new Date(Date.UTC(year, monthIndex, 1)); // tự chuẩn hóa tháng tràn (12 -> tháng 1 năm sau)
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, dim)));
}

function occurrences(bill, today) {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  if (bill.recurrence === "monthly") {
    return [monthlyDue(y, m, bill.due_day), monthlyDue(y, m + 1, bill.due_day)];
  }
  if (!bill.due_date) return [];
  const base = parseISO(bill.due_date);
  if (bill.recurrence === "yearly") {
    return [y, y + 1].map((yy) => monthlyDue(yy, base.getUTCMonth(), base.getUTCDate()));
  }
  return [base]; // recurrence "none": một lần
}

/**
 * Hóa đơn chưa thanh toán đến hạn trong cửa sổ `windowDays` kể từ hôm nay (kể cả quá hạn).
 * - monthly/yearly: chỉ tính từ đầu tháng hiện tại (quá hạn tháng trước không tự hiện).
 * - none (một lần): luôn hiện đến khi được đánh dấu đã trả.
 * Đã trả = `paid_months` chứa YYYY-MM của kỳ đó.
 */
export function upcomingBills(bills, todayISO, windowDays) {
  const today = parseISO(todayISO);
  const limit = addDays(today, windowDays);
  const floor = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const out = [];
  for (const bill of bills) {
    const paid = new Set(bill.paid_months ?? []);
    for (const due of occurrences(bill, today)) {
      if (bill.recurrence !== "none" && due < floor) continue;
      if (paid.has(toISO(due).slice(0, 7))) continue;
      if (due > limit) continue;
      out.push({ bill, dueDate: toISO(due), overdue: due < today });
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function totalBalance(accounts) {
  return accounts.reduce((sum, a) => sum + a.balance, 0);
}

/** "Tiền thực sự tiêu được" = tổng số dư − tiền giữ cho hóa đơn sắp tới. */
export function spendable(accounts, bills, todayISO, windowDays) {
  const upcoming = upcomingBills(bills, todayISO, windowDays);
  const total = totalBalance(accounts);
  const reserved = upcoming.reduce((sum, u) => sum + u.bill.amount, 0);
  return { total, reserved, spendable: total - reserved, upcoming };
}

/** Tổng hợp giao dịch (dùng cho mock; bản thật đọc monthly_summaries). Bỏ qua transfer. */
export function summarize(transactions) {
  const s = { total_expense: 0, total_income: 0, by_category: {}, by_person: {} };
  for (const t of transactions) {
    if (t.type === "expense") {
      s.total_expense += t.amount;
      s.by_category[t.category] = (s.by_category[t.category] ?? 0) + t.amount;
      s.by_person[t.paid_by] = (s.by_person[t.paid_by] ?? 0) + t.amount;
    } else if (t.type === "income") {
      s.total_income += t.amount;
    }
  }
  return s;
}
