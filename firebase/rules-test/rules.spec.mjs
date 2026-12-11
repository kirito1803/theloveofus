// Kiểm thử Firestore rules bằng emulator. CHƯA được chạy thử khi tạo file này.
// Cài một lần:  npm i -D @firebase/rules-unit-testing firebase
// Chạy:         npm run test:rules
// Đặt tên .spec.mjs để `npm test` (node --test) không tự chạy khi không có emulator.
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-theloveofus",
    firestore: { rules: readFileSync(new URL("./../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "members/u1"), { active: true });
    await setDoc(doc(db, "members/u2"), { active: true });
    await setDoc(doc(db, "members/off"), { active: false });
    await setDoc(doc(db, "messages/m1"), { from: "u1", to: "u2", text: "hi" });
  });
});

const as = (uid) => env.authenticatedContext(uid).firestore();

test("khách chưa đăng nhập bị từ chối", async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "accounts/a1")));
});
test("member đọc được document của chính mình, không đọc của người khác", async () => {
  await assertSucceeds(getDoc(doc(as("u1"), "members/u1")));
  await assertFails(getDoc(doc(as("u1"), "members/u2")));
});
test("tài khoản active=false và người lạ bị từ chối", async () => {
  await assertFails(getDoc(doc(as("off"), "accounts/a1")));
  await assertFails(getDoc(doc(as("stranger"), "accounts/a1")));
});
test("member ghi được tài khoản với số nguyên, bị từ chối với số thực", async () => {
  await assertSucceeds(setDoc(doc(as("u1"), "accounts/a1"), { name: "x", balance: 1000 }));
  await assertFails(setDoc(doc(as("u1"), "accounts/a2"), { name: "x", balance: 10.5 }));
});
test("giao dịch: created_by phải là người ghi", async () => {
  await assertSucceeds(setDoc(doc(as("u1"), "transactions/t1"), { amount: 5, created_by: "u1" }));
  await assertFails(setDoc(doc(as("u1"), "transactions/t2"), { amount: 5, created_by: "u2" }));
});
test("chat: không giả mạo người gửi; người nhận chỉ đổi read_at", async () => {
  await assertFails(setDoc(doc(as("u1"), "messages/m2"), { from: "u2", to: "u1", text: "x" }));
  await assertSucceeds(updateDoc(doc(as("u2"), "messages/m1"), { read_at: 1 }));
  await assertFails(updateDoc(doc(as("u2"), "messages/m1"), { text: "sửa" }));
  await assertFails(updateDoc(doc(as("u1"), "messages/m1"), { read_at: 1 }));
});
test("pet_state chỉ ghi được của chính mình", async () => {
  await assertSucceeds(setDoc(doc(as("u1"), "pet_state/u1"), { name: "a" }));
  await assertFails(setDoc(doc(as("u1"), "pet_state/u2"), { name: "a" }));
});
test("collection chưa khai báo bị từ chối mặc định", async () => {
  await assertFails(setDoc(doc(as("u1"), "unknown/x"), { a: 1 }));
});
