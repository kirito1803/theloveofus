# Trace index

| Ngày | Thư mục | Mục đích | Chạy lại được? | Dữ liệu bị ảnh hưởng | Trạng thái |
|---|---|---|---|---|---|
| _(chưa có)_ | | | | | |

| 2026-12-10 | `scripts/seed-finance.mjs` | Seed Finance demo | Có, upsert ID ổn định | Emulator: accounts, funds, bills, transactions, monthly_summaries (ID demo-) | Script đã viết, chưa chạy trên máy người dùng |

| 2026-12-11 | `trace/2026-12-11_finance-r02/NOTES.md` | Finance R02 UI patch | Có, kiểm tra hash trước khi ghi | Source/mock only, không ghi DB | Chờ apply và test local |

| 2026-12-11 | `trace/2026-12-11_finance-live/verify-rules.mjs` | Finance Live Pilot rules integration | Có, isolated demo project only | Synthetic emulator; no production writes | Chưa chạy integration |

| 2026-12-11 | `trace/2026-12-11_finance-live/verify-rules.mjs` | R03.1 kiểm thử xóa nguyên tử | Có | Isolated demo emulator only | Chờ chạy integration local |

| 2026-12-11 | `trace/2026-12-11_finance-r04/` | R04 rehearsal | Có | Emulator finance_r04_private, finance_r04_shared; không Cloud | Unit test độc lập; integration chờ local |

| 2026-12-11 | `scripts/finance-r05-server.mjs` | R05 authenticated gateway, explicit --cloud/--emulator | Có, command receipt | finance_r05_private, finance_r05_shared, finance_r05_commands | Chưa chạy Cloud; startup không ghi |

| 2026-12-11 | finance-r05-cleanup.mjs | Dọn revision, canonical R05 | Dry-run/backup | Source only, no database writes | Kiểm thử local sau apply |
