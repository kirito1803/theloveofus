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
3. **Một điểm đọc cấu hình:** `web/src/lib/config.js`. Tham số lấy từ `config/` (qua `npm run sync-config`), không hard-code. Endpoint và Firebase config lấy từ `web/env.js` (công khai, không phải secret).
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
│  └─ styles/base.css   biến màu, sáng/tối tự động, an toàn vùng tai thỏ
└─ test/                kiểm thử logic và hợp đồng (npm test)
```

## Chạy

```
npm run dev     # sync config + serve web/ tại http://localhost:5173
npm test        # 13 kiểm thử: tính toán Finance, hợp đồng dữ liệu, trang render được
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

Đăng nhập, form nhập giao dịch, biểu đồ, Firestore thật, PWA/service worker, bot và Worker, archive dữ liệu cũ, lọc theo `settings/{uid}`.

## Bước tiếp theo (gợi ý)

1. Giải nén vào repo, chạy `npm test` và `npm run dev`, xem `git diff`, commit, bật Pages và kiểm tra trang trên điện thoại.
2. Hoàn thiện visual Finance bằng mock: form nhập chi tiêu, đánh dấu hóa đơn đã trả, màn chia quỹ, biểu đồ tháng.
3. Viết `data/firestore.js` + đăng nhập + `firestore.rules` (kiểm thử emulator).
4. Khung Worker + bot nhập text (`cafe 45k`), rồi ảnh hóa đơn.
5. Chốt host cuối, thêm nhóm `archive` vào config (đóng gói dữ liệu cũ).

## Cập nhật Finance R01 (10/12/2026)

Auth Cloud và Emulator đã có. URL localhost với ?backend=emulator dùng Firestore adapter chỉ đọc, dữ liệu seed qua npm run seed -- --apply. Cloud vẫn dùng mock trong bộ nhớ; không tự fallback. Hai provider giữ đủ sáu method; addTransaction của Emulator cố ý từ chối mọi ghi. UI hiển thị nguồn dữ liệu và nhãn dữ liệu mẫu. SDK Firebase được tái sử dụng từ firebase-client.js. Chưa mở Finance production, chưa có realtime listener, form CRUD hoặc rules test tích hợp.
