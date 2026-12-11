import { assertDataSource } from "./contract.js";

export async function createDataSource(config) {
  const requested = config.env.dataSource ?? "mock";
  const localEmulator = typeof window !== "undefined"
    && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
    && new URLSearchParams(window.location.search).get("backend") === "emulator";
  // Finance R03.1: Cloud live by default; local mock and emulator explicitly selected.
  const browser = typeof window !== "undefined";
  const local = browser && ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const params = new URLSearchParams(browser ? window.location.search : "");
  if (browser && params.get("backend") === "emulator" && !local) throw new Error("Emulator chỉ được sử dụng trên localhost.");
  if (local && !localEmulator && params.get("finance") === "mock") {
    const { createMockDataSource } = await import("./mock.js");
    return assertDataSource(createMockDataSource());
  }
  // Finance R04 sandbox — cannot connect to production.
  if (params.get("finance") === "r04") {
    if (!localEmulator) throw new Error("Finance R04 chỉ chạy trên localhost với backend=emulator.");
    const { createR04DataSource } = await import("./finance-r04.js");
    return assertDataSource(await createR04DataSource());
  }
  const live = browser && (!localEmulator || params.get("finance") === "live");
  if (live) {
    const { createLiveFinanceDataSource } = await import("./finance-live.js");
    return assertDataSource(await createLiveFinanceDataSource(config));
  }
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
