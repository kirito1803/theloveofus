import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assertDataSource } from "../src/data/contract.js";
import { createMockDataSource } from "../src/data/mock.js";
import { createDataSource } from "../src/data/index.js";
import { render as renderFinance } from "../src/pages/finance.js";

const json = (p) => JSON.parse(readFileSync(new URL(`../../config/${p}`, import.meta.url), "utf8"));
const config = {
  app: json("app.config.json"),
  categories: json("categories.json"),
  userDefaults: json("user.defaults.json"),
  env: { dataSource: "mock" },
};

test("mock thỏa hợp đồng và từ chối số tiền không nguyên", async () => {
  const ds = assertDataSource(createMockDataSource(new Date("2026-12-09T00:00:00Z")));
  const tx = await ds.addTransaction({ amount: 10_000, type: "expense", category: "food", date: "2026-12-09", paid_by: "u1", source: "web" });
  assert.equal(tx.month, "2026-12");
  await assert.rejects(() => ds.addTransaction({ amount: 1.5, type: "expense", category: "food", date: "2026-12-09", paid_by: "u1", source: "web" }), TypeError);
});

test("assertDataSource báo thiếu hàm", () => {
  assert.throws(() => assertDataSource({ listAccounts() {} }), /thiếu hàm/);
});

test("createDataSource: firestore chưa cài đặt thì báo lỗi rõ, kind lạ bị từ chối", async () => {
  await assert.rejects(() => createDataSource({ env: { dataSource: "firestore" } }), /chưa được cài đặt/);
  await assert.rejects(() => createDataSource({ env: { dataSource: "abc" } }), /không hợp lệ/);
});

test("trang Finance render được từ dữ liệu mock qua hợp đồng", async () => {
  const el = { innerHTML: "" };
  const data = createMockDataSource();
  await renderFinance({ el, config, data });
  assert.match(el.innerHTML, /Tiền thực sự tiêu được/);
  assert.match(el.innerHTML, /Điện nước/);
  assert.match(el.innerHTML, /₫/);
});
