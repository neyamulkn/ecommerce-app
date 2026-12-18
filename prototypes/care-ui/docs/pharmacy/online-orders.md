# অনলাইন অর্ডার / Online Orders
**Portal:** Pharmacy · **Menu:** নেটওয়ার্ক ও অর্ডার → অনলাইন অর্ডার · **Routes:** `/pharmacy/online-orders` · **Who:** MGMT + pharmacist (`CLINICAL`); delivery settings = MGMT · **Plan/add-on:** **Pro** · **MVP phase:** 2

## 1. What it does
Receives orders patients place from the patient app (or landing "Find medicines") to this pharmacy: home delivery or pickup, payment COD / bKash, optionally with a prescription (sending the Rx with the order **is** the patient's consent for this pharmacy to open it). Flow: নতুন → অর্ডার নিন (accepted) → প্যাক করা শুরু (preparing) → রাইডারকে দিন / পিকআপের জন্য তৈরি (stock deducted, invoice created) → ডেলিভারি হয়েছে / রোগী নিয়ে গেছেন; or বাতিল with a reason the patient sees. Patients can also send just a **prescription photo**: the pharmacist builds the cart and sends a quote the patient confirms in the app. Delivery settings: areas, charge, free-above, minimum order, hours, auto-accept (only fully in-stock orders), pickup, COD, bKash.

## 2. Screens
| Screen / overlay | Purpose | Main action |
|---|---|---|
| Header + stats | নতুন · চলমান · আজ ডেলিভারি (৳) | ডেমো অর্ডার · ডেলিভারি সেটিং |
| Photo orders panel (`PhotoOrders`) | Rx-photo orders waiting for a cart | open builder (ReviewModal: photo left, lines right) → "কার্ট রোগীর অ্যাপে পাঠান" |
| ChipTabs নতুন / চলমান / সম্পন্ন / সেটিং | order cards: id, patient, time, item count, payment, delivery/pickup, Rx badge, "স্টকে কম", total | open |
| Order DetailDrawer (wide) | 5-step progress; who ordered / for whom (family member); address or pickup; payment; linked Rx (code, doctor, BMDC, access status); lines with stock ✓/✗ + rack; subtotal, delivery charge, total; "কিছু ওষুধ কম আছে — কাছের ফার্মেসি থেকে আনুন"; invoice no / reject reason | footer per status: বাতিল (FormPopover reason) + অর্ডার নিন · প্যাক করা শুরু · রাইডারকে দিন (স্টক কমবে) / পিকআপের জন্য তৈরি · ডেলিভারি হয়েছে |
| Delivery settings card | area chips + add, charge, free above, min order, hours, toggles | সেভ করুন |

## 3. User flows
1. Patient Nasrin orders for her father (Rx 3QW9D1 attached, COD, home) → notification "নতুন অনলাইন অর্ডার ORD-501" → pharmacist opens → all lines in stock → "অর্ডার নিন" (stock **reserved**) → patient notified.
2. "প্যাক করা শুরু" → picks from racks shown → "রাইডারকে দিন" → invoice INV-… (FEFO deduction, dispensing register rows for Rx items) → status out_for_delivery → SMS to patient.
3. Rider delivers, collects COD → "ডেলিভারি হয়েছে" → payment recorded (cash in) → done.
4. Missing item → "কাছের ফার্মেসি থেকে আনুন" (stock-network.md) or reject "ওষুধ স্টকে নেই".
5. **Photo order**: patient uploads Rx photo → pharmacist builds cart (medicine, unit, qty) + note → quote (status `quote`, total incl. delivery) → patient confirms in app → order `new`/`accepted` path.

## 4. Business rules
- Visible only to the receiving pharmacy (`pharmacy_id`); patient sees status, reject reason, total.
- **Prescription**: Rx-only / controlled lines require a linked, issued prescription with access granted to this pharmacy (granted automatically when the patient attaches it — `via: order`) and remaining unfilled qty; otherwise the line is blocked and reject reason "বৈধ প্রেসক্রিপশন লাগবে" offered. Controlled medicines are never sold online (setting) — pickup with paper Rx only.
- Pricing: line amount = qty × unit base × batch MRP (server); delivery charge = setting unless subtotal ≥ `free_above`; subtotal < `min_order` → order not placeable (patient app) / warning.
- Delivery area must be in `areas` for home delivery.
- **Accept** creates `stock_reservations` for all lines (reduces sellable stock for counter sales); auto-accept only when every line is fully available and Rx checks pass; runs server-side on order creation.
- **Hand-over** (ready / out_for_delivery) = sale: `SaleService` creates the invoice with FEFO deduction, consumes reservations, writes dispensing register rows for Rx lines, marks Rx items dispensed (partial-aware). Customer matched by phone or created.
- Payment: bKash paid in app → `paid` at order time (platform/merchant txn id); COD → invoice `due` until "ডেলিভারি হয়েছে" records cash received; failed delivery → return to stock via sale return.
- Reject allowed in `new`/`accepted` (releases reservations); after hand-over use returns.
- Status set: `quote` (photo order awaiting patient) → `new` → `accepted` → `preparing` → `ready` | `out_for_delivery` → `delivered`; `rejected`, `cancelled` (by patient before preparing).
- Reservation expiry: accepted but not prepared within N hours (setting, default 4) → alert; pickup ready not collected in 24 h → cancel + restock.

## 5. Data (tables & key columns)
| Table | Key columns | Notes |
|---|---|---|
| `online_orders` | `id`, `pharmacy_id`, `outlet_id`, `number` (ORD-501), `patient_id`, `for_patient_id` null, `prescription_id` null, `photo_file_id` null, `delivery` (home/pickup), `address`, `area`, `payment_method` (COD/bKash), `payment_status` (unpaid/paid/refunded), `payment_ref`, `delivery_charge`, `subtotal`, `total`, `status`, `reject_reason`, `pharmacist_note`, `invoice_id` null, `accepted_by`, `at`, `accepted_at`, `handed_over_at`, `delivered_at` | index `(pharmacy_id, status, at)` |
| `online_order_lines` | `online_order_id`, `pharmacy_medicine_id`, `unit_code`, `qty`, `base_qty`, `price_per_base`, `amount`, `prescription_item_id` null, `available` (computed at accept) | |
| `delivery_settings` | `pharmacy_id`, `areas` json, `charge`, `free_above`, `min_order`, `hours`, `auto_accept`, `pickup`, `cod`, `bkash` | |
| `stock_reservations` | see requests-lost-demand.md (`source_type = online_order`) | |
| `prescription_access_grants` | grant `via = order`, `ref = order id` | rx-inbox-scan.md |
| `sales` / `sale_lines` | invoice created at hand-over, `channel = online`, `online_order_id` | pos.md |

## 6. API
| Method | Path | Request | Response | Permission |
|---|---|---|---|---|
| GET | `/api/v1/pharmacy/online-orders` | `tab` (new/active/done), `page` | `OnlineOrderResource[]` (lines + availability + total) | `orders.view` (CLINICAL, Pro) |
| GET | `/api/v1/pharmacy/online-orders/{id}` | — | detail incl. Rx summary (if access) | `orders.view` |
| POST | `/api/v1/pharmacy/online-orders/{id}/accept` | — | resource (+ reservations) | `orders.manage` — `setOrderStatus('accepted')` |
| POST | `/api/v1/pharmacy/online-orders/{id}/reject` | `reason` | resource | `orders.manage` — `pcRejectOrder` |
| POST | `/api/v1/pharmacy/online-orders/{id}/prepare` | — | resource | `orders.manage` — `setOrderStatus('preparing')` |
| POST | `/api/v1/pharmacy/online-orders/{id}/hand-over` | `idempotency_key` | resource + `invoice_id` | `orders.manage` + `pos.sell` — `completeSale` + `pcPatchOrder` |
| POST | `/api/v1/pharmacy/online-orders/{id}/delivered` | `cash_collected?` | resource | `orders.manage` — `setOrderStatus('delivered')` |
| POST | `/api/v1/pharmacy/online-orders/{id}/quote` | `lines[{medicine_id, unit_code, qty}]`, `note` | resource (status quote, total) | `orders.manage` — `net_quotePhotoOrder` |
| GET/PATCH | `/api/v1/pharmacy/delivery-settings` | settings fields | settings | MGMT — `pcSetDelivery` |
| (patient app) POST | `/api/v1/patient/orders` | `pharmacy_id`, `lines[]` or `photo`, `rx_id?`, `delivery`, `address`, `payment` | order | patient — `placeOrder` |
| (patient app) POST | `/api/v1/patient/orders/{id}/confirm-quote` | — | order | patient |

## 7. Backend responsibilities (not visible on screen)
- `OnlineOrderService` state machine; `place()` (patient side) validates settings (area, min order), computes server prices, grants Rx access (`via=order`) in the same transaction, runs auto-accept if enabled.
- `accept()` — lock order + availability check per line under batch locks → reservations; Rx validation (`PrescriptionDispenseGuard`).
- `handOver()` — one transaction: consume reservations, `SaleService::create(channel=online)` (FEFO, WAC profit, dispensing register, Rx items dispensed qty), link invoice, status, payment status (bKash paid → paid; COD → due).
- Scheduler: `online-orders:stale` every 15 min → new > 10 min unanswered → push again + owner SMS; accepted > 4 h not prepared → alert; `online-orders:pickup-expire` hourly → ready pickup > 24 h → cancel + release/return.
- Events: `OnlineOrderPlaced` → pharmacy push + bell (`ord-…`), sound in POS; `OnlineOrderAccepted/Rejected/Ready/OutForDelivery/Delivered` → patient push/SMS (queue `notifications`/`sms`); `QuoteSent` → patient.
- Policies: `OnlineOrderPolicy` (tenant + CLINICAL + Pro).
- Audit: accept/reject (reason), hand-over (invoice), delivered (cash), quote.
- Performance: list counts per tab from an indexed status query; detail loads Rx only when access exists.

## 8. Integrations with other modules
- Patient portal (place order, photo order, confirm quote, tracking), Rx Inbox (access via order, Rx items), POS/Sales (invoice, receipt, returns), Stock (reservations, FEFO), Stock Network (missing items), Customers (match by phone, due for COD), Finance (bKash merchant, COD cash), DGDA registers (dispensing rows), Notifications.

## 9. Edge cases
- Patient cancels while preparing → allowed until hand-over; reservations released.
- Price changed between order and hand-over → keep the price shown to the patient at accept (snapshot) unless MRP rule forbids (then notify).
- Rx partially dispensed elsewhere already → only remaining qty allowed.
- COD rider returns undelivered → sale return (good condition → stock), order `cancelled`.
- Two staff accept at once → order row lock.

## 10. Open questions
- Who delivers (own rider vs 3rd-party) and whether to track riders.
- bKash online payment: platform-collected vs pharmacy merchant account (no wallet).
- Auto-accept with Rx-only lines — allowed if Rx attached and valid?
- Reservation timeout default.

## 11. Prototype reference
- Screens: `src/portals/pharmacy/OnlineOrders.jsx` (`useOrderMath`, `OrderSheet`, `DeliverySettings`), `src/portals/pharmacy/flows/Connections.jsx` (`PhotoOrders`, cart builder ReviewModal).
- Actions: `placeOrder`, `setOrderStatus` (shared.js), `pcRejectOrder`, `pcPatchOrder`, `pcSetDelivery` (pharmacyCare), `net_quotePhotoOrder` (network), `completeSale` (store).
- State: `orders` (ORD-501 new COD with Rx RX-26-3QW9D1 for pt5, ORD-497 delivered), `pc_delivery`.
- Prototype gaps: "অর্ডার নিন" toast says "ওষুধ তুলে রাখা হলো" but nothing is reserved; COD orders are invoiced as fully paid at hand-over (before cash is collected); `freeAbove` / `minOrder` are not applied; auto-accept runs in the browser; Rx-only lines without Rx and dispensing-register rows are not handled.

## আপডেট ২০২৬-১১-১৪ — "ব্যস্ত" সুইচ

- পেজের ওপরে: "ভিড়/লোক কম? নতুন অর্ডার থামান: ৩০ মিনিট · ১ ঘণ্টা · আজকের জন্য" → `pc_delivery.pausedUntil`। সময় শেষে নিজে চালু; "এখনই চালু করুন" বাটন।
- রোগীর অ্যাপে (Medicines.jsx OrderSheet) ওই দোকানে "এখন অর্ডার নিচ্ছে না — X-এ আবার চালু" আর অর্ডার বাটন বন্ধ।
