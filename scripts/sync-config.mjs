// Sao chép config/*.json vào web/config/ để web tĩnh tải được (relative fetch).
// web/config/ nằm trong .gitignore: nguồn sự thật duy nhất là thư mục config/ ở gốc repo.
// Chạy: npm run sync-config  (cũng được gọi trong deploy workflow)
import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = ["app.config.json", "categories.json", "user.defaults.json"];
const out = path.join(root, "web", "config");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const f of files) await cp(path.join(root, "config", f), path.join(out, f));
console.log(`Synced ${files.length} config files -> web/config/`);
