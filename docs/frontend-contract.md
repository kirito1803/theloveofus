# Frontend contract (hợp đồng mỏng)

## Ta đang làm gì

Một lớp khung rất mỏng cho `web/` để ba việc không bị khóa vào nhau:

1. **Giao diện** (làm bằng dữ liệu giả trước),
2. **Dữ liệu thật** (Firestore, bot Telegram, Worker, làm sau),
3. **Host** (GitHub Pages / Cloudflare / Firebase Hosting, chốt sau).

Chỉ chốt những thứ đắt khi đổi (cách trang truy cập dữ liệu, cách đọc config, kiểu routing). Phần còn lại để mở. Xem thêm ADR 0005.

## Bảy quy tắc

1. **Hash routing** (`#/finance`): chạy mọi host, không cần cấu hình fallback.
2. **Đường dẫn tương đối** cho asset và file cấu hình (an toàn khi site ở đường dẫn con như `/theloveofus/`).
3. **Một điểm đọc cấu hình:** `web/src/lib/config.js`. Tham số lấy từ `config/` (qua `npm run sync-config`), không hard-code. Endpoint lấy từ `web/env.js`; Firebase web config ở `web/src/lib/firebase-config.js` (công khai, bảo vệ bằng referrer + rules, xem ADR 0006).
4. **Đầu ra là file tĩnh.** Không SSR, không `_redirects`, không Functions của host.
5. **Trang chỉ gọi lớp dữ liệu** (`data.listAccounts()`...), không import Firebase hay gọi `fetch` trực tiếp. Hợp đồng ở `web/src/data/contract.js`; hai bản cài đặt `mock.js` và `firestore.js`.
6. **Đăng nhập email/mật khẩu** (hoặc popup), tránh `signInWithRedirect`.
7. **Mọi chuỗi động qua `esc()`** trước khi vào `innerHTML`; tiền là số nguyên VND qua `lib/money.js`.

## Cấu trúc

```
web/
├─ index.html           vỏ trang + điều hướng
├─ env.js               cài đặt công khai (dataSource, workerBaseUrl, firebase)
├─ config/              (gitignore) bản sao config/ do sync-config sinh ra
├─ src/
│  ├─ main.js           khởi động: config -> dữ liệu -> router -> trang
│  ├─ router.js         parse hash
│  ├─ routes.js         đăng ký trang (trang chưa làm trỏ pages/todo.js)
│  ├─ pages/            mỗi trang export render({el, params, route, config, data})
│  ├─ data/             contract.js, index.js, mock.js, firestore.js (chưa làm)
│  ├─ lib/              config, html, money, date, finance-calc (hàm thuần)
│  ├─ auth-entry.js    cổng đăng nhập, kiểm tra members, rồi import main.js
│  ├─ components/       theme-picker
│  └─ styles/           design-tokens, foundation, components, base, theme, auth
└─ test/                kiểm thử logic và hợp đồng (npm test)
```

## Chạy

```
npm run dev     # sync config + serve web/ tại http://localhost:5173
npm test        # kiểm thử: Finance, hợp đồng dữ liệu, theme engine
```

Không có Node: `Copy-Item config web\config -Recurse -Force` rồi `python -m http.server 5173 -d web`.

Deploy thử: bật Settings > Pages > Source = **GitHub Actions** trong repo, rồi push `main`. Workflow chạy test, sync config và đăng `web/` lên `https://<user>.github.io/<repo>/`.

## Mong đợi sau bước này

- Mở web thấy thanh điều hướng 8 trang, trang **Tài chính** chạy bằng dữ liệu giả: "tiền thực sự tiêu được", hóa đơn sắp tới, chi theo danh mục, quỹ. 7 trang còn lại hiện "Chưa làm".
- Sửa giao diện thoải mái mà không đụng backend, xem trên điện thoại qua GitHub Pages.
- Khi làm dữ liệu thật chỉ cần viết `data/firestore.js` thỏa cùng hợp đồng và đổi `dataSource` trong `env.js`; trang không phải sửa.

## Hành vi cần biết

- **Cửa sổ hóa đơn** (`finance.upcoming_bill_window_days`, mặc định 30 ngày) có thể chứa **hai kỳ** của cùng một hóa đơn hằng tháng (kỳ quá hạn tháng này chưa đánh dấu trả + kỳ tháng sau). Cả hai đều bị tính vào số tiền giữ. Hóa đơn hằng tháng/năm quá hạn từ tháng trước không tự hiện; hóa đơn một lần thì hiện đến khi được đánh dấu trả.
- "Đã trả" nghĩa là `paid_months` chứa `YYYY-MM` của kỳ đó (UI đánh dấu trả chưa làm).
- Hợp đồng dữ liệu hiện mới có phần Finance. Thêm hàm mới thì cập nhật `REQUIRED_METHODS`, cả hai bản cài đặt và `docs/data-model.md`.

## Cố ý chưa làm

Form nhập giao dịch, biểu đồ, Firestore thật, PWA/service worker, bot và Worker, archive dữ liệu cũ, lọc theo `settings/{uid}`.

## Bước tiếp theo (gợi ý)

1. Giải nén vào repo, chạy `npm test` và `npm run dev`, xem `git diff`, commit, bật Pages và kiểm tra trang trên điện thoại.
2. Hoàn thiện visual Finance bằng mock: form nhập chi tiêu, đánh dấu hóa đơn đã trả, màn chia quỹ, biểu đồ tháng.
3. Viết `data/firestore.js` + đăng nhập + `firestore.rules` (kiểm thử emulator).
4. Khung Worker + bot nhập text (`cafe 45k`), rồi ảnh hóa đơn.
5. Chốt host cuối, thêm nhóm `archive` vào config (đóng gói dữ liệu cũ).

## Cập nhật Finance R01 (10/12/2026)

Auth Cloud và Emulator đã có. URL localhost với ?backend=emulator dùng Firestore adapter chỉ đọc, dữ liệu seed qua npm run seed -- --apply. Cloud vẫn dùng mock trong bộ nhớ; không tự fallback. Hai provider giữ đủ sáu method; addTransaction của Emulator cố ý từ chối mọi ghi. UI hiển thị nguồn dữ liệu và nhãn dữ liệu mẫu. SDK Firebase được tái sử dụng từ firebase-client.js. Chưa mở Finance production, chưa có realtime listener, form CRUD hoặc rules test tích hợp.


## Finance R02 — mock UX preview

R02 dùng lớp getFinancePreview() tùy chọn riêng của mock provider, giữ nguyên sáu method bắt buộc và seed R01. Không đổi Firestore schema/rules; Emulator vẫn hiển thị R01 read-only. Preview tạo snapshot dữ liệu giả trong bộ nhớ; không lưu localStorage/Cloud. Hai vai u1/u2 chỉ dùng để thử giao diện, không phải UID hoặc security boundary. Không gian cá nhân chỉ hiện tài khoản/quỹ cá nhân và giao dịch cá nhân của vai đó. Không gian chung hiện tài khoản/quỹ chung và mọi giao dịch được chia sẻ, gồm khoản chi từ tài khoản riêng; không đồng nhất tổng chi với số dư chung. Giao dịch tài khoản chung phải chia sẻ, giao dịch tài khoản riêng mặc định riêng tư. Chỉ sửa/xóa giao dịch mới của chính vai tạo; số dư thay đổi theo delta, không đối soát lịch sử fixture. Tài khoản/quỹ mới có số tiền ban đầu giả; chỉ chủ sở hữu sửa metadata, không đổi phạm vi hoặc reset số dư. Góp quỹ, chuyển khoản, phân quyền thật, xóa tài khoản/quỹ và cập nhật số dư thủ công chưa triển khai.


## Finance Live Pilot R03 (2026-12-11)

Opt-in localhost via ?finance=live#/finance (Cloud); add backend=emulator for sandbox. No automatic fallback. UID is Auth UID; active membership is required on every rules request. New collections finance_accounts, finance_transactions, finance_shared_entries, finance_funds, finance_bills. No seed or migration; create documents through UI. Account has opening_balance, balance, last_entry, immutable owner/scope/created_at. Transaction append-only and linked atomically to balance; negative balance rejected. Personal transaction remains private even when shared: matching sanitized projection (no account_id or balance) is created atomically. Shared-account transaction is visible to both; private wallet details are never queried by partner. Account and fund metadata owner-only. Bills manual paid status, no balance debit; record expense first. Fund reserved_amount is tracking only, no transfer. Pilot totals computed client-side from authorized current-month entries (queries currently fetch authorized scope history); no monthly_summaries until consistent write design. Dates/calendar validity checked by client; rules enforce date/month shape, positive integer money, categories and ownership. Categories whitelist in rules mirrors config/categories.json; update together. No transaction edit/delete, transfer, recurring auto debit, backup or realtime yet. Existing mock and R01 unchanged. Production deploy must follow isolated rules test and two-user verification; no real finance data in repo.


## Finance R03.1 — Live CRUD (2026-12-11)

Cloud live mặc định trong browser; localhost ?finance=mock giữ mock; ?backend=emulator giữ R01, thêm &finance=live cho live sandbox. Không seed, không reset Cloud, không fallback. deleteTransaction(id) chỉ người tạo; Firestore transaction đảo delta của số dư và xóa giao dịch gốc cùng projection nếu có. Nếu xóa thu nhập dẫn đến số dư âm, từ chối toàn bộ. last_entry là ID lần biến động gần nhất (có thể trỏ tới giao dịch đã xóa), không dùng làm khóa ngoại. Không đổi số dư đầu kỳ, không sửa giao dịch hoặc xóa tài khoản/quỹ/hóa đơn. Xóa vĩnh viễn; xác nhận trước khi xóa. Hóa đơn đánh dấu đã trả độc lập, xóa giao dịch không bỏ dấu đã trả. Chưa backup tự động; chỉ deploy sau khi kiểm thử rules cô lập và kiểm tra rules Cloud hiện có.


## Finance R04 rehearsal

Sandbox Firestore riêng, chỉ localhost Emulator; R03.1 Cloud giữ nguyên. Tách phần sở hữu tiền, kỳ quỹ, góp/ứng/hoàn, nợ và thống kê. Chi tiết và migration gate: `docs/features/finance-r04.md`. Chưa bật production.


## Finance R05 — Cloud pilot (2026-12-11)

R04 model qua API Node localhost tin cậy, Firebase Admin SDK; không mở quyền client R05. Namespace finance_r05_private/{uid}, finance_r05_shared/main, finance_r05_commands/{uid}/entries/{id}. Xác thực token, đúng cặp UID, active membership, custodian cố định, transaction + idempotency receipt. Không seed/migrate R03.1; snapshot đầu kỳ tự đối soát, R05 không dùng song song R03.1. Giới hạn kích thước state và chưa archive. Xem docs/features/finance-r05.md. Chưa kiểm thử Cloud/Emulator tích hợp ở máy tác giả patch.


## Finance R05 canonical — 2026-12-11

Finance chỉ dùng R05 ledger gateway.

- Cloud mặc định.
- ?backend=emulator để thử nghiệm.
- Không fallback mock hoặc R01–R04.
- API vẫn cần chạy trên localhost.
- UI tại web/src/pages/finance.js.
- Core model tại web/src/lib/finance-ledger.js.
- Revision cũ được sao lưu source trước khi bỏ khỏi runtime.
- Không xóa hay migrate collection Cloud cũ.
- Không sửa Firestore Rules.
- Kỳ và tab đang xem lưu trong sessionStorage.
- Không lưu số dư trong sessionStorage.
- Chưa archive CSV/Drive.
- Chưa hỗ trợ truy cập từ xa.

