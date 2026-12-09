// HỢP ĐỒNG lớp dữ liệu. Mọi trang chỉ gọi các hàm này, KHÔNG import Firebase/fetch trực tiếp.
// Hai bản cài đặt: ./mock.js (dữ liệu giả, làm visual) và ./firestore.js (dữ liệu thật).
// Thêm hàm mới = thêm vào REQUIRED_METHODS + cả hai bản cài đặt + docs/data-model.md.
//
// @typedef {{id:string, name:string, balance:number, kind:"cash"|"bank"|"ewallet"}} Account
// @typedef {{id:string, name:string, kind:string, reserved_amount:number}} Fund
// @typedef {{id:string, name:string, amount:number, recurrence:"none"|"monthly"|"yearly",
//            due_day?:number, due_date?:string, paid_months?:string[]}} Bill
// @typedef {{id:string, amount:number, type:"expense"|"income"|"transfer", category:string,
//            merchant?:string, note?:string, date:string, month:string, paid_by:string,
//            source:"web"|"telegram_text"|"telegram_receipt"}} Transaction
// @typedef {{total_expense:number, total_income:number,
//            by_category:Record<string,number>, by_person:Record<string,number>}} MonthlySummary
//
// listAccounts(): Promise<Account[]>
// listFunds(): Promise<Fund[]>
// listBills(): Promise<Bill[]>
// listTransactions({month}): Promise<Transaction[]>     // month = "YYYY-MM"
// getMonthlySummary(month): Promise<MonthlySummary>
// addTransaction(tx): Promise<Transaction>             // amount phải là số nguyên VND

export const REQUIRED_METHODS = [
  "listAccounts",
  "listFunds",
  "listBills",
  "listTransactions",
  "getMonthlySummary",
  "addTransaction",
];

export function assertDataSource(ds) {
  const missing = REQUIRED_METHODS.filter((m) => typeof ds?.[m] !== "function");
  if (missing.length) throw new Error(`Data source thiếu hàm: ${missing.join(", ")}`);
  return ds;
}
