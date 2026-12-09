// Bản cài đặt dữ liệu thật (CHƯA LÀM). Phải thỏa hợp đồng ở ./contract.js.
// Ánh xạ khi làm (xem docs/data-model.md):
//   listAccounts      -> collection "accounts"
//   listFunds         -> collection "funds"
//   listBills         -> collection "bills"
//   listTransactions  -> "transactions" where month == X, order by date desc (có index)
//   getMonthlySummary -> document "monthly_summaries/{YYYY-MM}" (không quét transactions)
//   addTransaction    -> ghi "transactions" + cộng dồn monthly_summaries bằng increment
// Lưu ý: dùng Firebase Auth email/mật khẩu (tránh signInWithRedirect), phân trang khi đọc danh sách dài.
export async function createFirestoreDataSource(_config) {
  throw new Error("Firestore data source chưa được cài đặt. Xem docs/frontend-contract.md.");
}
