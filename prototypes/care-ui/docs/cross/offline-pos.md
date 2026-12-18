# অফলাইন POS / Offline POS (design for the real build)
**Portal:** Pharmacy · **Menu:** POS (`/pharmacy/pos`) status chip "নেট নেই", POS ⋯ menu "নেট বন্ধ (ডেমো)" · **Who:** SELLERS on a counter device · **Plan/add-on:** all plans (Admin module `offline_pos` = beta, off by default) · **MVP phase:** 2

## 1. What it does
A pharmacy must keep selling when the internet drops. The counter device keeps a local copy of what it needs (medicines, packs, prices, batches with stock, customers, settings, permissions), finishes sales locally with **offline invoice numbers** (`C1-OFF-0001`), queues the sales and SMS, and **syncs** when the connection is back. If an offline sale sold more than the server stock, the owner gets a "স্টক মেলান" alert — never a silent negative stock.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| POS top strip | connection chip (অনলাইন / নেট নেই · N বাকি sync), last sync time | tap → sync sheet |
| Sync sheet | queue list (sales, SMS) with amounts, progress | "এখন মেলান" |
| Toasts | "নেট নেই — বিক্রি চলছে, নেট এলে মিলবে", "N টি অফলাইন বিক্রি সার্ভারে Sync হয়েছে" | — |
| Bell | "স্টক মেলান — <medicine>" → stock count | open count |
| Sales history | `pendingSync` badge on offline invoices | — |

## 3. User flows
1. Net drops (`navigator.onLine` false or API timeouts) → `sales_netDown = true` → POS keeps working from IndexedDB.
2. Cashier sells → local FEFO on the device's batch copy → invoice id from the device sequence `C1-OFF-0001` → receipt printed → sale + SMS put in the outbox (`sales_offQueue`).
3. Net returns → background sync uploads the outbox in order (batch of 20) → server re-applies each sale in a transaction → returns server invoice id mapping + any shortage → device clears `pendingSync`, sends queued SMS, stores alerts.
4. Shortage → `sales_stockAlerts` row + owner notification → owner counts the shelf (stock count) → resolves the alert.

## 4. Business rules
- Offline numbers are unique per device: prefix = counter code (`C1`, `C2` … registered per outlet device), sequence persisted locally and reserved in blocks from the server when online (e.g. 200 numbers).
- The server keeps the offline number as the invoice number (no renumbering) so printed receipts match.
- Allowed offline: cash/bKash-manual/card-manual/due sales within the customer's last known credit limit, held bills, returns from invoices that exist locally. Not allowed offline: price override / discount above cap needing remote OTP (PIN override with locally cached hashed PINs is allowed), Rx code pull (needs server), online payments, new customer with credit > 0 (quick add with credit 0 allowed).
- Register must be open; the open register session is cached; day close requires online sync first.
- Stock rule: device decrements its own copy; server applies FEFO on its real batches at sync; if real stock < sold → sale still stands (goods are gone) and the short quantity is booked as an **oversell** with an alert, never as negative stock silently. Setting `negativeStock` stays off for online sales.
- Prices: offline uses the last synced price list; price updates while offline apply on next sync (sale keeps the price charged).
- Conflict policy: server is the source of truth for stock, customer due and prices; the device is the source of truth for "what was sold at what price at what time".
- Data cached on the device must be encrypted at rest (WebCrypto key from login) and wiped on logout if the queue is empty; logout with a non-empty queue is blocked ("আগে Sync করুন").
- Max offline age: 72 h; after that the POS asks to go online (prices/stock too old).

## 5. Data (tables & key columns)
| Table / store | Key columns | Notes |
|---|---|---|
| `devices` (server) | id, organization_id, outlet_id, code (C1), name, last_seen_at, last_sync_at, offline_seq_reserved_to | tenant scoped |
| `offline_sync_batches` | id, device_id, received_at, items, ok, failed, payload_hash | idempotency |
| `sales` | + `source` (online/offline), `device_id`, `offline_at`, `synced_at`, `client_uuid` (unique) | idempotent upload |
| `stock_alerts` (= `sales_stockAlerts`) | id, organization_id, outlet_id, invoice_id, medicine_id, short_qty, status (open/done), done_at, done_by | |
| IndexedDB `catalog` | medicines, packs, prices, barcodes | versioned snapshot |
| IndexedDB `stock` | batches (id, medicine, batch, expiry, qty) | per outlet |
| IndexedDB `customers` | id, name, phone, due, limit, discount | |
| IndexedDB `outbox` | id (uuid), kind (sale/sms/return/cash_entry), payload, created_at, attempts | ordered |
| IndexedDB `meta` | device code, seq, last_sync, register session | |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| POST | `/api/v1/pharmacy/devices` | `{ outlet_id, name }` | `{ code, seq_block }` | MGMT |
| GET | `/api/v1/pharmacy/offline/snapshot?since=` | — | delta of catalog, prices, batches, customers, perms, settings | SELLERS |
| POST | `/api/v1/pharmacy/offline/reserve-numbers` | `{ device_id, count }` | `{ from, to }` | SELLERS |
| POST | `/api/v1/pharmacy/offline/sync` | `{ device_id, items: [{ client_uuid, kind, payload, created_at }] }` | `{ results: [{ client_uuid, ok, invoice_id, oversold: [{medicine_id, short}] }] }` | SELLERS (`sales_syncBatch`) |
| GET | `/api/v1/pharmacy/stock-alerts` / PATCH `{id}` | `{ status: done }` | rows | MGMT/inventory (`sales_resolveStockAlert`) |

## 7. Backend responsibilities (not visible on screen)
- `OfflineSyncService::apply()` per item in its own DB transaction, ordered by `created_at`; idempotent by `client_uuid` (re-upload returns the original result).
- Sale apply = same `SaleService::complete()` as online with flag `offline=true`: FEFO with `SELECT … FOR UPDATE` on batches; shortage → `stock_alerts` + audit "Offline oversell"; customer due updated; dispensing register rows; events fired after commit (SMS, loyalty, refill).
- Queued SMS sent with original timestamps in the log (`queuedAt`).
- Queue `offline-pos-sync` (admin Jobs shows it), retries 3×; poison item → marked failed, owner notified, rest continue.
- Service worker (`sw.js`) caches the app shell; Background Sync API where available, else retry on `online` event + every 60 s.
- Audit: device registration, every oversell, every failed item.

## 8. Integrations with other modules
POS, held sales, returns, register/day close (must be synced), customers (due), SMS, stock count (alert resolution), dispensing register, reports (offline invoices included after sync), admin System → Jobs.

## 9. Edge cases
- Same batch sold offline on two devices → both sync; second gets the oversell alert.
- Price changed on server while offline → sale keeps the offline price; P&L uses actual price; report flag "offline price".
- Customer paid due on device A offline and device B online → server applies both; due floors at 0 and the excess is recorded as advance (open question).
- Device lost with unsynced sales → owner sees device last sync; numbers in the reserved block not received are listed as "missing".
- Clock wrong on device → server stores device time and receive time; reports use device time but flag > 10 min skew.

## 10. Open questions
- Landing/role pages and POS_BRIEF still say offline selling is "শীঘ্রই" while the prototype POS already queues offline sales — confirm the launch scope.
- Allow returns/void offline?
- Advance balance when overpaying a due.

## 11. Prototype reference
`src/mock/slices/pharmacySales.js` (`sales_offline`, `sales_netDown`, `sales_offQueue`, `sales_offSeq`, `sales_lastSyncAt`, `sales_stockAlerts`, actions `sales_setOffline`, `sales_setNetDown`, `sales_nextOfflineId`, `sales_queueSale`, `sales_syncBatch`, `sales_resolveStockAlert`, `sales_syncPending`, offline branch of `sales_sendSms`, `OFFLINE_COUNTER`), `src/mock/store.jsx` (`completeSale` accepts given `id`), `src/main.jsx` (service worker), `src/portals/pharmacy/menu.js` (bell "স্টক মেলান"), `business.js` (`adm_modules.offline_pos`, `adm_jobs` offline-pos-sync).
