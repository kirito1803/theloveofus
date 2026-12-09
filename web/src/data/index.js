// Chọn bản cài đặt theo window.ENV.dataSource ("mock" | "firestore").
import { assertDataSource } from "./contract.js";

export async function createDataSource(config) {
  const kind = config.env.dataSource ?? "mock";
  if (kind === "mock") {
    const { createMockDataSource } = await import("./mock.js");
    return assertDataSource(createMockDataSource());
  }
  if (kind === "firestore") {
    const { createFirestoreDataSource } = await import("./firestore.js");
    return assertDataSource(await createFirestoreDataSource(config));
  }
  throw new Error(`dataSource không hợp lệ: ${kind}`);
}
