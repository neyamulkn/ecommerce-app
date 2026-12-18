# অর্ডার ও মাল বুঝে নেওয়া / Purchase Orders & Goods Receive (GRN)
**Portal:** Pharmacy · **Menu:** কেনা → অর্ডার ও মাল বুঝে নেওয়া · **Routes:** `/pharmacy/purchase-orders` (`?tab=requests|offers|po|receive`) · **Who:** MGMT, store, purchase_manager (`PURCHASE`) · **Plan/add-on:** Pro (plan feature "Supplier network + Goods Receive"); direct PO + GRN also on Starter (open question) · **MVP phase:** 2

> 2026-11-16: the easy way in — **কেনার তালিকা → অর্ডার কার্ড → দর → রাজি** creates the PO here (`fromDeal`); this page continues from "ordered". Rules: [../cross/order-deal.md](../cross/order-deal.md).

## 1. What it does
The pharmacy ↔ supplier ordering pipeline: চাহিদা (request for quotes) → অফার তুলনা → অর্ডার (PO) → সাপ্লায়ার মাল পাঠায় (dispatch with batch/expiry) → **মাল বুঝে নিন (GRN)**. A request can go to one supplier, selected suppliers, or every supplier in the zone, with options: "আগে পছন্দের সাপ্লায়ার, পরে সবাই" (escalate after N hours), substitutes allowed (exact / same company / equivalent generic), hide pharmacy name until an offer is accepted, urgent. The pharmacy compares offers and **chooses** one (no first-accept-wins). Stock rises **only** when the GRN is confirmed, line by line, with received / damaged / wrong counts.

### 2026-11-14 — GRN rules in the prototype
- Accepted per line = min(sent, এসেছে − নষ্ট − ভুল মাল); more than sent shows "শুধু … নেওয়া হবে — বাড়তিটা ফেরত দিন বা আলাদা বিল নিন".
- এসেছে / নষ্ট / ভুল are kept on the PO line (`received, damaged, wrong`) — the discrepancy record (backend `grn_discrepancies`).
- An expired line can't be accepted; a line with no expiry needs MM/YY typed from the pack (no +500-day default, no invented batch — `GRN-<PO>-n` only when the supplier gave none). `receivePO(poId, accepted, { checks, expiries })`.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Stats | খোলা চাহিদা · নতুন অফার · পথে আছে · অপেক্ষায় কাস্টমার | — |
| Tab চাহিদা পাঠানো | request cards: visibility, suppliers, lines, option badges, escalation countdown | অফার দেখুন · এখনই সবাইকে দেখান · অন্যভাবে পেয়েছি (FormPopover reason) |
| New request Modal (wide) | lines editor, কারা দেখবে (একজন / বাছাই করা / এলাকার সবাই), escalate toggle + hours (1/2/4/8/24), বিকল্প চলবে?, পরিচয় গোপন, জরুরি, note | চাহিদা পাঠান |
| Tab অফার তুলনা | offers side by side: supplier, rate/unit, ETA, note; best rate highlighted | অফার নিন → PO |
| Tab অর্ডার | POs with status filter (ordered/dispatched/received) | details |
| Direct PO Modal "সরাসরি অর্ডার" | supplier + lines with rate | অর্ডার দিন |
| Tab মাল বুঝে নিন | dispatched POs | open GRN |
| GRN Modal "মাল বুঝে নিন — PO-77" | per line: sent qty, batch, expiry, rate; inputs এসেছে / নষ্ট / ভুল মাল → নেবেন; variance warning; short-expiry box; footer total → supplier ledger | নিশ্চিত করুন |

## 3. User flows
1. **Urgent request**: Azithrocin out → (Requests or OOS sheet) → নতুন চাহিদা → 2 Box → বাছাই করা: Rahman + ABC → urgent → send → suppliers get push/SMS instantly.
2. Offers arrive (OF-1 ৳420 today 6 PM, OF-2 ৳435 tomorrow) → অফার তুলনা → pick OF-1 → PO created for Rahman, other offers closed, waiting requests → `ordered`; if identity was hidden it is revealed now.
3. **Preferred first**: request to preferred only with escalate 2 h → no answer → job (or "এখনই সবাইকে দেখান") makes it zone-public.
4. **Dispatch** (supplier portal): supplier enters batch/expiry per line → PO `dispatched` → pharmacy notification "সাপ্লায়ার মাল পাঠিয়েছে — PO-77 · মাল বুঝে নিন".
5. **GRN**: store counts → Seclo 4 Box received, 0 damaged; Fexo 2 sent, 1 damaged → নেবেন 1 → confirm → stock + batches + WAC, purchase PUR-… created (paid 0), supplier due += accepted value, damaged qty reported back to supplier.
6. **Fulfilled externally**: bought elsewhere → "অন্যভাবে পেয়েছি" → reason → request closed, open offers closed.

## 4. Business rules
- Request visibility: `private` (1 supplier), `selected` (chosen ids), `zone` (all platform suppliers serving the pharmacy's zone). Local (non-platform) suppliers receive requests by SMS link.
- Normal-restock demand auto-shared to connected/preferred suppliers only if `net_settings.auto_share_connected`; zone-public publishing needs the pharmacy's action unless `publish_public = auto` (see requests-lost-demand.md).
- Escalation: `escalate.preferred_first` + `public_after_hours`; at deadline with no open offer → visibility `zone`, `escalated_at`.
- Offers: one per supplier per request revision; rate per offered unit; ETA text; validity (default 24 h). Pharmacy accepts exactly one → PO; others `closed`. No auto-accept.
- `hide_identity`: suppliers see area + lines only until acceptance.
- PO lines: medicine, unit, qty, rate (from offer or typed). PO statuses: `ordered → dispatched → received` (`cancelled` before dispatch). Supplier must provide batch no + expiry at dispatch for connected suppliers.
- **GRN**: `accepted = received − damaged − wrong`, each ≥ 0; accepted ≤ dispatched qty (more → separate free/extra line needing note); value = accepted × rate; short-expiry lines need reason; expired lines must be rejected (not accepted).
- Confirming GRN = stock-in (batches with supplier's batch/expiry, cost = rate / unit_base, WAC update, movement `goods_receive`), purchase record, supplier ledger `purchase` entry, PO `received`, linked supplier request `completed`, waiting requests `received`.
- Damaged/wrong quantities create a `grn_discrepancies` row sent to the supplier (credit/replace) — never silently dropped.
- Missing expiry on a dispatched line → GRN must enter it (no default dates).

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `supplier_requests` | `id`, `pharmacy_id`, `number` (SRQ-11), `visibility` (private/selected/zone), `zone_id`, `urgent`, `need_type` (waiting/today/normal), `alt_pref` (exact/same_company/generic), `hide_identity`, `escalate_preferred_first`, `public_after_hours`, `escalated_at`, `status` (open/offered/ordered/completed/closed), `closed_reason`, `note`, `created_by`, `at` | |
| `supplier_request_lines` | `supplier_request_id`, `pharmacy_medicine_id` / `master_medicine_id`, `unit_code`, `qty` | |
| `supplier_request_recipients` | `supplier_request_id`, `supplier_id`, `channel` (app/sms), `seen_at` | |
| `supplier_request_sources` | `supplier_request_id`, `medicine_request_id` | demand → request link (`fromRequests`) |
| `supplier_offers` | `id`, `supplier_request_id`, `supplier_id`, `rate`, `unit_code`, `eta_text`, `note`, `valid_till`, `status` (open/accepted/closed/expired), `at` | |
| `purchase_orders` | `id`, `pharmacy_id`, `outlet_id`, `number` (PO-77), `supplier_id`, `supplier_request_id` null, `offer_id` null, `status` (draft/ordered/dispatched/received/cancelled), `total`, `ordered_at`, `dispatched_at`, `received_at`, `created_by` | |
| `purchase_order_lines` | `id`, `purchase_order_id`, `pharmacy_medicine_id`, `unit_code`, `qty`, `rate`, `batch_no`, `expiry_date`, `mrp_per_base` | batch/expiry filled at dispatch |
| `goods_receipts` | `id`, `pharmacy_id`, `outlet_id`, `number` (GRN-…), `purchase_order_id`, `purchase_id`, `received_by`, `received_at`, `issues_count`, `total_accepted` | |
| `goods_receipt_lines` | `goods_receipt_id`, `purchase_order_line_id`, `received_qty`, `damaged_qty`, `wrong_qty`, `accepted_qty`, `batch_no`, `expiry_date`, `short_expiry_reason`, `batch_id` | |
| `grn_discrepancies` | `goods_receipt_line_id`, `kind` (damaged/wrong/short/extra), `qty`, `value`, `status` (open/credited/replaced/closed) | supplier sees it |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/supplier-requests` | `status` | `SupplierRequestResource[]` | `purchase.view` |
| POST | `/api/v1/pharmacy/supplier-requests` | `lines[]`, `visibility`, `supplier_ids[]`, `urgent`, `alt_pref`, `hide_identity`, `escalate{preferred_first, public_after_hours}`, `note`, `from_requests[]` | resource | `purchase.create` — `sendSupplierRequest` |
| POST | `/api/v1/pharmacy/supplier-requests/{id}/escalate` | — | resource | `purchase.create` — `stk_escalateRequest` |
| POST | `/api/v1/pharmacy/supplier-requests/{id}/close` | `reason` | resource | `purchase.create` — `stk_fulfillExternally` |
| POST | `/api/v1/pharmacy/supplier-offers/{id}/accept` | — | `PurchaseOrderResource` | `purchase.create` — `acceptOffer` |
| GET | `/api/v1/pharmacy/purchase-orders` | `status` | list | `purchase.view` |
| POST | `/api/v1/pharmacy/purchase-orders` | `supplier_id`, `lines[{medicine_id, unit_code, qty, rate}]` | resource | `purchase.create` — `createPO` |
| POST | `/api/v1/pharmacy/purchase-orders/{id}/cancel` | `reason` | resource | `purchase.create` |
| POST | `/api/v1/pharmacy/purchase-orders/{id}/receive` | `lines[{line_id, received, damaged, wrong, batch_no?, expiry?, short_expiry_reason?}]`, `idempotency_key` | `{ goods_receipt, purchase_id }` | `purchase.receive` — `receivePO` + `stk_logShortExpiry` |
| (supplier portal) POST | `/api/v1/supplier/requests/{id}/offers` | `rate`, `unit_code`, `eta`, `note` | offer | supplier — `submitOffer` |
| (supplier portal) POST | `/api/v1/supplier/purchase-orders/{id}/dispatch` | `lines[{line_id, batch_no, expiry, qty}]` | PO | supplier — `dispatchPO` |

## 7. Backend responsibilities (not visible on screen)
- `SupplierRequestService` (fan-out to recipients by visibility/zone, identity masking in supplier-facing Resources), `OfferService` (accept in a transaction: lock request row, status must be open/offered, create PO, close others, update linked medicine requests).
- `GoodsReceiveService::confirm()` one transaction: lock PO (`status = dispatched`), validate lines, create GRN + discrepancies, create purchase (same code path as purchase.md `PurchaseService::post` with `source = grn`), `StockLedger::in()` (type `goods_receive`), WAC, supplier ledger, PO/request status, requests → `received`.
- Scheduler: `supplier-requests:escalate` every 10 min (deadline passed, no open offer → zone); `supplier-offers:expire` hourly; `purchase-orders:dispatch-overdue` daily 10:00 (ordered > ETA + 24 h → remind supplier / notify pharmacy); `grn:pending-reminder` every 2 h during shop hours (dispatched not received > 4 h).
- Events: `SupplierRequestSent` → supplier push/SMS (urgent instant, normal in the supplier's digest); `OfferSubmitted` → pharmacy notification "Nটা সাপ্লায়ার অফার — দাম মিলিয়ে একটা বেছে নিন"; `OfferAccepted` → winning supplier + losers informed; `PurchaseOrderDispatched` → pharmacy "মাল বুঝে নিন"; `GoodsReceived` (+ discrepancies) → supplier.
- Policies: `PurchaseOrderPolicy`, `SupplierRequestPolicy`; supplier-side policies ensure a supplier only sees requests addressed to it/its zone.
- Audit: request sent/escalated/closed, offer accepted, PO created/cancelled, GRN confirmed with variances.

## 8. Integrations with other modules
- Requests & lost demand (open demand → supplier requests), Stock reorder tab (draft POs per supplier), Purchase (GRN creates a purchase; history shows both), Suppliers (ledger, terms, connected status), Supplier portal (feed, offers, dispatch), Stock (stock-in), Notifications bell (dispatched POs, offers).

## 9. Edge cases
- Two offers accepted concurrently by two staff → request row lock; second gets 409.
- Supplier dispatches fewer lines than ordered → missing lines received as 0 (short) → discrepancy.
- PO to a local supplier (no portal) → pharmacy marks "মাল এসেছে" and enters batch/expiry in GRN directly.
- GRN for a medicine whose pack changed since the PO → convert with the PO line's `pack_version_id`.
- Offer rate per Box but request in Strips → server converts; show per-base comparison.

## 10. Open questions
- Is direct PO + GRN available on Starter (only the network/offers part Pro)?
- Payment terms at GRN (pay now vs due by `supplier_terms.terms_days`) — capture payment in the GRN modal?
- Offer validity default and whether suppliers can revise offers.

## 11. Prototype reference
- **MR orders (`MrOrders`, top of the page):** when the supplier's MR takes an order at our counter it arrives here as "proposed" with lines + rates; **ঠিক আছে** → normal order (supplier dispatches) · **বাতিল** → cancelled. Also counted in Dashboard "সাপ্লায়ারের অর্ডার / আদায় নিশ্চিত করুন". Goods arrive with the supplier's real batch + expiry (godown FEFO). See `docs/cross/one-side-or-both.md`.
- Screen: `src/portals/pharmacy/PurchaseOrders.jsx` (`NewRequestSheet`, `POSheet`, `GrnSheet`, `ExternalPopover`, `RequestOptionBadges`, `LinesEditor`).
- Actions: `sendSupplierRequest`, `submitOffer` (demo button), `acceptOffer`, `createPO`, `dispatchPO`, `receivePO` (shared.js); `stk_escalateRequest`, `stk_fulfillExternally`, `stk_logShortExpiry` (pharmacyStock).
- State: `supplierRequests` (SRQ-11 offered with OF-1/OF-2, SRQ-09 zone), `purchaseOrders` (PO-77 dispatched, PO-74 received) in `src/mock/trade.js`; `EXTERNAL_REASONS`.
- Prototype gaps: damaged/wrong counts are discarded (only accepted qty reaches `receivePO`); accepted can exceed dispatched; missing expiry defaults to +500 days; GRN purchase is created with `paid: 0` and no payment option.

## আপডেট ২০২৬-১১-১৪ — কম মাল এলে "বাকি মাল" অর্ডার

- `receivePO`: যে লাইনে accepted < পাঠানো (কম/ভাঙা/ভুল), না-আসা অংশ নিয়ে একই সাপ্লায়ারের নতুন PO (`status: 'ordered'`, `backorderOf`) নিজে থেকে খোলে; আসল PO-তে `backorderId`। PO কার্ডে অ্যাম্বার ব্যাজ।
- অপেক্ষমাণ কাস্টমারের চাহিদা (`requests`) এখন শুধু যতটুকু মাল এসেছে ততজনের জন্য 'received' — আগে রিজার্ভ করা, তারপর জরুরি, তারপর পুরোনো। বাকিরা অপেক্ষায় থাকে (ভুল "মাল এসেছে" নয়)।
