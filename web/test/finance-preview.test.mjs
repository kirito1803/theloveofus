import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../../scripts/seed-finance.mjs";
import { createFirestoreDataSource } from "../src/data/firestore.js";

test("seed is deterministic, demo-only and totals reconcile", async () => {
  const writes = await buildSeed("2026-12-10");
  assert.equal(writes.length, 14);
  assert.deepEqual(writes, await buildSeed("2026-12-10"));
  assert.ok(writes.every(w => w.update.name.startsWith("projects/demo-theloveofus/") && w.update.name.split("/").at(-1).startsWith("demo-") && w.update.fields.demo.booleanValue));
  assert.equal(new Set(writes.map(w => w.update.name)).size, writes.length);
  const summary = writes.find(w => w.update.name.endsWith("monthly_summaries/demo-2026-12")).update.fields;
  const expense = writes.filter(w => w.update.fields.type?.stringValue === "expense").reduce((s,w) => s + Number(w.update.fields.amount.integerValue),0);
  assert.equal(Number(summary.total_expense.integerValue), expense);
  assert.equal(expense, 627000);
  assert.equal(Number(summary.total_income.integerValue), 15000000);
});
test("seed clamps sample dates to current day", async () => {
  const writes = await buildSeed("2026-12-01");
  assert.ok(writes.filter(w => w.update.fields.type).every(w => w.update.fields.date.stringValue === "2026-12-01"));
});
test("Firestore adapter rejects cloud and anonymous", async () => {
  await assert.rejects(() => createFirestoreDataSource({}, {client:{mode:"cloud"}}), /production/);
  await assert.rejects(() => createFirestoreDataSource({}, {client:{mode:"emulator",projectId:"demo-theloveofus",auth:{currentUser:null}}}), /đăng nhập/);
});
test("Firestore preview queries demo only and rejects writes", async () => {
  const sdk = {
    collection:(_,name)=>name,
    where:(...args)=>args,
    query:(...args)=>args,
    getDocsFromServer:async q=>{
      assert.deepEqual(q[1],["demo","==",true]);
      if(q[0]==="monthly_summaries") {
        assert.deepEqual(q[2],["month","==","2026-12"]);
        return {docs:[{id:"demo-2026-12",data:()=>({total_expense:0})}]};
      }
      return {docs:[{id:"demo-a",data:()=>({balance:10})}]};
    }
  };
  const ds=await createFirestoreDataSource({}, {client:{mode:"emulator",projectId:"demo-theloveofus",auth:{currentUser:{uid:"test"}},db:{}},sdk});
  assert.equal((await ds.listAccounts())[0].id,"demo-a");
  assert.equal((await ds.getMonthlySummary("2026-12")).total_expense,0);
  await assert.rejects(()=>ds.addTransaction({}),/chỉ đọc/);
});
