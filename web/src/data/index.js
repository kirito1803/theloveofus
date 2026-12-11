import { assertDataSource } from "./contract.js";

export async function createDataSource(config) {
  const requested = config.env.dataSource ?? "mock";
  const localEmulator = typeof window !== "undefined"
    && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
    && new URLSearchParams(window.location.search).get("backend") === "emulator";
  const kind = localEmulator ? "firestore" : requested;
  if (kind === "mock") {
    const { createMockDataSource } = await import("./mock.js");
    return assertDataSource(createMockDataSource());
  }
  if (kind === "firestore") {
    const { createFirestoreDataSource } = await import("./firestore.js");
    return assertDataSource(await createFirestoreDataSource(config));
  }
  throw new Error("dataSource không hợp lệ: " + kind);
}
