// Synthetic Finance fixture. Default dry-run. --apply writes to local demo Firestore only.
// Upsert fixed demo IDs; no deletions, no writes to membership or production.
import { pathToFileURL } from "node:url";
import { createMockDataSource } from "../web/src/data/mock.js";
import { todayISO } from "../web/src/lib/date.js";

const root = "projects/demo-theloveofus/databases/(default)/documents";
const endpoint = "http://127.0.0.1:8080/v1/" + root + ":commit";
export function encodeValue(value) {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (value && typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  throw new TypeError("Unsupported seed value");
}
function encodeFields(obj) {
  return Object.fromEntries(Object.entries(obj).map(([k,v]) => [k, encodeValue(v)]));
}
export async function buildSeed(date = todayISO()) {
  const month = date.slice(0,7);
  const mock = createMockDataSource(undefined, date);
  const writes = [];
  const add = (collection, id, data) => {
    writes.push({ update: { name: root + "/" + collection + "/demo-" + id,
      fields: encodeFields({ ...data, demo: true }) } });
  };
  for (const [name, rows] of [
    ["accounts", await mock.listAccounts()], ["funds", await mock.listFunds()],
    ["bills", await mock.listBills()], ["transactions", await mock.listTransactions({month})]
  ]) {
    for (const {id, ...data} of rows) add(name, name === "transactions" ? month + "-" + id : id, data);
  }
  add("monthly_summaries", month, { month, ...await mock.getMonthlySummary(month) });
  return writes;
}
async function main() {
  const args = process.argv.slice(2);
  if (args.some(a => a !== "--apply")) throw new Error("Usage: npm run seed -- [--apply]");
  const writes = await buildSeed();
  console.log("Finance demo:", writes.length, "documents");
  for (const w of writes) console.log(w.update.name);
  if (!args.includes("--apply")) {
    console.log("DRY RUN — npm run seed -- --apply để ghi vào Emulator.");
    return;
  }
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: "Bearer owner" },
    body: JSON.stringify({ writes }), signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("Emulator seed failed: " + response.status + " " + await response.text());
  console.log("Seed completed:", (await response.json()).writeResults.length, "documents.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => { console.error(err.message); process.exitCode = 1; });
}
