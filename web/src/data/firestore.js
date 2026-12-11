// Finance R01: synthetic, read-only Firestore preview. Never accesses cloud Finance.
export async function createFirestoreDataSource(_config, dependencies) {
  if (!dependencies && typeof window === "undefined") {
    throw new Error("Firestore production chưa được cài đặt.");
  }
  const client = dependencies?.client ?? await (await import("../lib/firebase-client.js")).getFirebaseClient();
  if (client.mode !== "emulator" || client.projectId !== "demo-theloveofus") {
    throw new Error("Firestore production chưa được cài đặt. Dùng Emulator để xem dữ liệu mẫu.");
  }
  if (!client.auth.currentUser) throw new Error("Cần đăng nhập Emulator.");
  const sdk = dependencies?.sdk ?? await import("https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js");
  const { db } = client;
  const { collection, doc, query, where, getDocsFromServer, getDocFromServer } = sdk;
  const list = async (name, ...constraints) => {
    const snapshot = await getDocsFromServer(query(collection(db, name), where("demo", "==", true), ...constraints));
    return snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
  };
  return {
    mode: "emulator",
    async listAccounts() { return list("accounts"); },
    async listFunds() { return list("funds"); },
    async listBills() { return list("bills"); },
    async listTransactions({ month }) {
      return (await list("transactions", where("month", "==", month))).sort((a,b) => b.date.localeCompare(a.date));
    },
    async getMonthlySummary(month) {
      // Query rather than get so missing demo summaries return an empty result, not permission denied.
      const rows = await list("monthly_summaries", where("month", "==", month));
      const summary = rows.find(r => r.id === "demo-" + month);
      if (!summary) throw new Error("Chưa có thống kê mẫu tháng " + month + ". Chạy npm run seed -- --apply.");
      return summary;
    },
    async addTransaction() { throw new Error("Finance Emulator R01 chỉ đọc. Chưa mở ghi giao dịch."); }
  };
}
