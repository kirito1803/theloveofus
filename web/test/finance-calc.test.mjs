import test from "node:test";
import assert from "node:assert/strict";
import { upcomingBills, spendable, summarize } from "../src/lib/finance-calc.js";
import { assertVND, formatVND } from "../src/lib/money.js";
import { esc } from "../src/lib/html.js";

const monthly = (id, amount, due_day, paid_months = []) =>
  ({ id, name: id, amount, recurrence: "monthly", due_day, paid_months });

test("spendable = tổng số dư - hóa đơn trong cửa sổ", () => {
  const accounts = [{ balance: 4_000_000 }, { balance: 6_000_000 }];
  const r = spendable(accounts, [monthly("rent", 4_000_000, 5)], "2026-12-01", 30);
  assert.equal(r.total, 10_000_000);
  assert.equal(r.reserved, 4_000_000);
  assert.equal(r.spendable, 6_000_000);
});

test("kỳ đã trả (paid_months) không bị giữ tiền", () => {
  const r = upcomingBills([monthly("rent", 1, 5, ["2026-12"])], "2026-12-01", 30);
  assert.equal(r.length, 0);
});

test("quá hạn trong tháng hiện tại vẫn được tính và đánh dấu overdue", () => {
  const r = upcomingBills([monthly("rent", 1, 5)], "2026-12-10", 5);
  assert.equal(r.length, 1);
  assert.equal(r[0].dueDate, "2026-12-05");
  assert.equal(r[0].overdue, true);
});

test("kỳ tháng sau lọt vào cửa sổ, vượt năm", () => {
  const r = upcomingBills([monthly("rent", 1, 5, ["2026-12"])], "2026-12-20", 30);
  assert.deepEqual(r.map((x) => x.dueDate), ["2027-01-05"]);
});

test("due_day 31 được kẹp về ngày cuối tháng 2", () => {
  const r = upcomingBills([monthly("x", 1, 31)], "2027-02-01", 30);
  assert.equal(r[0].dueDate, "2027-02-28");
});

test("hóa đơn một lần luôn hiện đến khi trả; hàng năm không hiện kỳ quá hạn tháng trước", () => {
  const once = { id: "o", name: "o", amount: 1, recurrence: "none", due_date: "2026-06-01" };
  const yearly = { id: "y", name: "y", amount: 1, recurrence: "yearly", due_date: "2020-01-10" };
  const r = upcomingBills([once, yearly], "2026-12-09", 30);
  assert.deepEqual(r.map((x) => x.bill.id), ["o"]);
});

test("summarize bỏ qua transfer và cộng đúng theo danh mục/người", () => {
  const s = summarize([
    { type: "expense", amount: 100, category: "food", paid_by: "u1" },
    { type: "expense", amount: 50, category: "food", paid_by: "u2" },
    { type: "income", amount: 1000, category: "salary", paid_by: "u1" },
    { type: "transfer", amount: 999, category: "other", paid_by: "u1" },
  ]);
  assert.equal(s.total_expense, 150);
  assert.equal(s.total_income, 1000);
  assert.deepEqual(s.by_category, { food: 150 });
  assert.deepEqual(s.by_person, { u1: 100, u2: 50 });
});

test("tiền phải là số nguyên VND", () => {
  assert.throws(() => assertVND(1.5), TypeError);
  assert.match(formatVND(1500000), /1\.500\.000/);
});

test("esc chặn chèn HTML", () => {
  assert.equal(esc('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
});
